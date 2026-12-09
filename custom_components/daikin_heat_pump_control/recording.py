"""Recordings of the CAN and UART traffic.

A recording takes every log line of the buses for a chosen maximum time
(`MINUTES`) without a panel being open; with goals it ends earlier, once the
heat pump went through the chosen ones of hot water, heating and defrost
(`logic.recording_goals`). The maximum time always ends it. Each recording counts its heating, hot water and
defrost (`contents`) and whether this instance was the master all the time
(`master`: without it the requests of the other instance are missing), kept
in the list and at the end of the file. It starts with a survey of the UART
registers when this instance may run one. The lines go to a part file in
batches; when the recording ends, the part file becomes a compressed log file
in the format of the export of the debug panel (head `device` and `lines`).

A recording ends when its time is over, when it is stopped, when the disk
has less than `MIN_FREE` left, and when the entry is unloaded or Home
Assistant stops. A recording starts only with at least `MIN_FREE` free. A part file left behind (Home
Assistant did not stop cleanly) is finished when the entry is set up again.
"""

import asyncio
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import datetime, timedelta
import gzip
import json
import logging
from pathlib import Path
import re
import shutil
from typing import TYPE_CHECKING, Any, Final

from aiohttp import web

from homeassistant.components.http import KEY_HASS_USER, HomeAssistantView
from homeassistant.core import CALLBACK_TYPE, HassJob, HomeAssistant, callback
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.helpers.http import KEY_HASS
from homeassistant.helpers.storage import Store
from homeassistant.loader import async_get_integration
from homeassistant.util import dt as dt_util

from .const import DOMAIN, Bus
from .debug import Line, bus_log
from .debug_store import LIVE, LOG_FORMAT, LOG_VERSION
from .device import device_info, master_status
from .logic.recording_goals import (
    GOALS,
    PumpState,
    RecordingContents,
    RecordingGoals,
    pump_state,
)
from .uart.scheduler import EXTRA_INTERVAL_MS

if TYPE_CHECKING:
    from .debug_store import DebugStore
    from .runtime import DaikinConfigEntry

_LOGGER = logging.getLogger(__name__)

MINUTES: Final = (1, 10, 30, 60, 120, 300, 720, 1440)
MAX_MINUTES: Final = max(MINUTES)
EXTRA_INTERVAL_S: Final = EXTRA_INTERVAL_MS // 1000
FLUSH_INTERVAL: Final = timedelta(seconds=10)
NOTIFY_DELAY: Final = 1.0
STORAGE_VERSION: Final = 1
SAVE_DELAY: Final = 10.0
ID_PATTERN: Final = re.compile(r"^\d{8}T\d{6}Z$")
# Free space on the disk of the recordings a recording needs to start and run.
MIN_FREE: Final = 100 * 1024 * 1024

DONE: Final = "done"
COMPLETE: Final = "complete"
STOPPED: Final = "stopped"
RESTART: Final = "restart"
INTERRUPTED: Final = "interrupted"
SAVED: Final = "saved"
DISK_FULL: Final = "disk_full"

type Listener = Callable[[dict[str, Any]], None]


class RecordingError(Exception):
    """A recording cannot start or be deleted; the code tells why."""

    def __init__(self, code: str) -> None:
        """Initialize with the reason."""
        super().__init__(code)
        self.code = code


def recordings_dir(hass: HomeAssistant) -> Path:
    """Return the folder of the recordings."""
    return Path(hass.config.path(DOMAIN, "recordings"))


# Values the goals of a recording "until complete" read from the coordinators.
_CAN_KEYS: Final = ("mode_of_operating", "status_kompressor", "temperature_outside")
_UART_KEYS: Final = (
    "mode_of_operating",
    "3_way_valve",
    "defrost_operation",
    "inv_freq",
    "outdoor_temp",
)


def _head(device: dict[str, Any], started: datetime, recording: dict[str, Any]) -> str:
    """Return the start of a log file up to the opening of `lines`."""
    head = json.dumps(
        {
            "format": LOG_FORMAT,
            "version": LOG_VERSION,
            "exported": started.isoformat(),
            "recording": recording,
            "device": device,
        },
        ensure_ascii=False,
        separators=(",", ":"),
    )
    return f'{head[:-1]},"lines":['


def _append(path: Path, text: str) -> None:
    with path.open("a", encoding="utf-8") as file:
        file.write(text)


def _finish(part: Path, target: Path, tail: dict[str, Any] | None = None) -> int:
    """Close the lines of a part file, compress it to the target; return the size.

    The entries of `tail` (contents, goals) follow the lines.
    """
    text = "".join(
        f",{json.dumps(key)}:{json.dumps(value)}" for key, value in (tail or {}).items()
    )
    _append(part, f"\n]{text}}}\n")
    with part.open("rb") as source, gzip.open(target, "wb") as compressed:
        shutil.copyfileobj(source, compressed)
    part.unlink()
    return target.stat().st_size


def _recover(part: Path, target: Path) -> tuple[int, float] | None:
    """Finish a part file left behind; return its size and its last change."""
    if not part.exists():
        return None
    changed = part.stat().st_mtime
    if part.stat().st_size == 0:
        part.unlink()
        return None
    return _finish(part, target), changed


def _disk_usage(folder: Path) -> tuple[int, int]:
    """Return free and total bytes of the disk of a folder (or its nearest parent)."""
    path = folder
    while not path.exists() and path != path.parent:
        path = path.parent
    usage = shutil.disk_usage(path)
    return usage.free, usage.total


def _size(path: Path) -> int:
    return path.stat().st_size if path.exists() else 0


def _remove(*paths: Path) -> None:
    for path in paths:
        path.unlink(missing_ok=True)


@dataclass(slots=True)
class _Active:
    item: dict[str, Any]
    minutes: int
    started: datetime
    part: Path
    buffer: list[str] = field(default_factory=list)
    head: str | None = None
    wrote_line: bool = False
    closed: bool = False
    survey: dict[str, Any] | None = None
    goals: RecordingGoals | None = None
    # Extra UART registers asked during the recording, or why there are none.
    extra: dict[str, Any] | None = None
    contents: RecordingContents = field(default_factory=RecordingContents)
    unsubs: list[CALLBACK_TYPE] = field(default_factory=list)


def _wanted(active: _Active) -> list[str]:
    return list(active.goals.wanted) if active.goals else []


class Recordings:
    """The recordings of a config entry and the one running."""

    def __init__(self, hass: HomeAssistant, entry: DaikinConfigEntry) -> None:
        """Initialize for a config entry."""
        self.hass = hass
        self.entry = entry
        self.folder = recordings_dir(hass)
        self._store: Store[dict[str, Any]] = Store(
            hass, STORAGE_VERSION, f"{DOMAIN}.{entry.entry_id}.recordings"
        )
        self.items: list[dict[str, Any]] = []
        self.active: _Active | None = None
        self._listeners: list[Listener] = []
        self._unsub_notify: CALLBACK_TYPE | None = None
        self._lock = asyncio.Lock()
        # Free and total bytes of the disk, bytes of the running part file.
        self.disk: tuple[int, int] | None = None
        self._part_size = 0

    # --------------------------------------------------------------- files

    def file(self, recording_id: str) -> Path:
        """Return the log file of a finished recording."""
        return self.folder / f"{recording_id}.json.gz"

    def _part(self, recording_id: str) -> Path:
        return self.folder / f"{recording_id}.part"

    def find(self, recording_id: str) -> dict[str, Any] | None:
        """Return a recording by its id."""
        return next((item for item in self.items if item["id"] == recording_id), None)

    # --------------------------------------------------------------- store

    async def async_load(self) -> None:
        """Load the list; finish recordings that Home Assistant left open."""
        data = await self._store.async_load()
        items = data.get("items", []) if isinstance(data, dict) else []
        self.items = [item for item in items if isinstance(item, dict)]
        changed = False
        for item in list(self.items):
            if item.get("ended") is not None:
                continue
            changed = True
            recovered = await self.hass.async_add_executor_job(
                _recover, self._part(item["id"]), self.file(item["id"])
            )
            if recovered is None:
                self.items.remove(item)
                continue
            size, changed_at = recovered
            item["ended"] = dt_util.utc_from_timestamp(changed_at).isoformat()
            item["reason"] = INTERRUPTED
            item["size"] = size
        if changed:
            await self._store.async_save(self._data())

    async def async_refresh_disk(self) -> None:
        """Read the free space of the disk and the size of the running recording."""
        self.disk = await self.hass.async_add_executor_job(_disk_usage, self.folder)
        active = self.active
        self._part_size = (
            await self.hass.async_add_executor_job(_size, active.part) if active else 0
        )

    def _disk_full(self) -> bool:
        return self.disk is not None and self.disk[0] < MIN_FREE

    def _data(self) -> dict[str, Any]:
        return {"items": self.items}

    def _save_later(self) -> None:
        self._store.async_delay_save(self._data, SAVE_DELAY)

    async def async_remove(self) -> None:
        """Remove the stored list and the files of the recordings."""
        data = await self._store.async_load()
        items = data.get("items", []) if isinstance(data, dict) else []
        ids = [item["id"] for item in items if isinstance(item, dict)]
        await self._store.async_remove()
        paths = [self.file(recording_id) for recording_id in ids]
        paths += [self._part(recording_id) for recording_id in ids]
        await self.hass.async_add_executor_job(_remove, *paths)

    # ----------------------------------------------------------- listeners

    def state(self) -> dict[str, Any]:
        """Return the running recording and the list, newest first."""
        active = self.active
        return {
            "active": None
            if active is None
            else {
                "id": active.item["id"],
                "started": active.item["started"],
                "ends": active.item["ends"],
                "minutes": active.minutes,
                "goals_wanted": _wanted(active),
                "goals": active.goals.status() if active.goals else None,
                "contents": active.contents.status(),
                "master": active.item["master"],
                "lines": active.item["lines"],
                "survey": active.survey,
                "extra": active.extra,
            },
            "recordings": [item for item in reversed(self.items) if item.get("ended")],
            "disk": None
            if self.disk is None
            else {
                "free": self.disk[0],
                "total": self.disk[1],
                "recordings": self._part_size
                + sum(item.get("size") or 0 for item in self.items),
                "min_free": MIN_FREE,
            },
        }

    @callback
    def async_subscribe(self, listener: Listener) -> CALLBACK_TYPE:
        """Send the state to `listener` whenever it changes."""
        self._listeners.append(listener)

        @callback
        def _remove() -> None:
            self._listeners.remove(listener)

        return _remove

    @callback
    def _notify(self) -> None:
        if self._unsub_notify is not None:
            self._unsub_notify()
            self._unsub_notify = None
        state = self.state()
        for listener in list(self._listeners):
            listener(state)

    @callback
    def _notify_later(self) -> None:
        """Notify at most once per `NOTIFY_DELAY` while lines come in."""
        if self._unsub_notify is not None:
            return

        @callback
        def _fire(_now: Any) -> None:
            self._unsub_notify = None
            self._notify()

        self._unsub_notify = async_call_later(
            self.hass,
            NOTIFY_DELAY,
            HassJob(_fire, f"{DOMAIN} recording state", cancel_on_shutdown=True),
        )

    # ------------------------------------------------------------- record

    async def async_start(self, minutes: int, goals: Iterable[str] = ()) -> None:
        """Start a recording of the buses for at most `minutes`.

        With `goals` (of `GOALS`) it ends once they are reached and the tail
        is over; `minutes` ends it in any case.
        """
        if self.active is not None:
            raise RecordingError("active")
        if minutes not in MINUTES:
            raise RecordingError("minutes")
        goals = [goal for goal in GOALS if goal in set(goals)]
        await self.async_refresh_disk()
        if self._disk_full():
            self._notify()
            raise RecordingError(DISK_FULL)
        started = dt_util.utcnow().replace(microsecond=0)
        recording_id = started.strftime("%Y%m%dT%H%M%SZ")
        if self.find(recording_id) is not None:
            raise RecordingError("active")
        part = self._part(recording_id)
        await self.hass.async_add_executor_job(self._create, part)
        # the data store of the debug panel shows the recording from its start
        if (store := self.entry.runtime_data.debug_store) is not None:
            await store.async_clear(record=True)
        buses = sorted(bus.value for bus in self.entry.runtime_data.channels)
        item: dict[str, Any] = {
            "id": recording_id,
            "started": started.isoformat(),
            "ends": (started + timedelta(minutes=minutes)).isoformat(),
            "minutes": minutes,
            "goals_wanted": goals,
            "buses": buses,
            "lines": 0,
            "master": master_status(self.entry)["master"] is not False,
            "ended": None,
            "reason": None,
            "size": None,
        }
        self.items.append(item)
        active = self.active = _Active(
            item=item,
            minutes=minutes,
            started=started,
            part=part,
            goals=RecordingGoals(goals) if goals else None,
        )
        await self._store.async_save(self._data())
        active.unsubs.append(
            bus_log(self.hass).async_subscribe(
                {Bus(bus) for bus in buses}, self._on_lines
            )
        )
        active.unsubs.append(
            async_call_later(
                self.hass,
                minutes * 60,
                HassJob(
                    self._on_end, f"{DOMAIN} recording end", cancel_on_shutdown=True
                ),
            )
        )
        active.unsubs.append(
            async_track_time_interval(
                self.hass, self._on_flush, FLUSH_INTERVAL, cancel_on_shutdown=True
            )
        )
        if not self._start_survey(active):
            await self._async_write_head(active)
        self._notify()
        if (store := self.entry.runtime_data.debug_store) is not None:
            store.async_notify()

    def _create(self, part: Path) -> None:
        self.folder.mkdir(parents=True, exist_ok=True)
        part.write_text("", encoding="utf-8")

    def _start_survey(self, active: _Active) -> bool:
        """Start a survey of the UART registers; False if none can run."""
        from .uart_coordinator import SurveyError  # noqa: PLC0415

        uart = self.entry.runtime_data.uart
        if uart is None:
            active.extra = {"registers": [], "skipped": "no_uart"}
            return False
        try:
            uart.async_start_survey(self._on_survey)
        except SurveyError as err:
            _LOGGER.debug("Recording without a new survey: %s", err.code)
            active.extra = {"registers": [], "skipped": err.code}
            return False
        active.survey = {"progress": 0, "total": 256}
        return True

    @callback
    def _on_survey(self, message: dict[str, Any]) -> None:
        active = self.active
        if active is None:
            return
        if "progress" in message:
            active.survey = {
                "progress": message["progress"],
                "total": message["total"],
            }
            self._notify_later()
            return
        active.survey = None
        self._start_extra(active, message)
        self.hass.async_create_task(
            self._async_write_head(active), f"{DOMAIN} recording head"
        )
        self._notify()

    def _start_extra(self, active: _Active, message: dict[str, Any]) -> None:
        """Ask the registers that answered in the survey and are not polled."""
        from .uart_coordinator import extra_registers  # noqa: PLC0415

        uart = self.entry.runtime_data.uart
        if "aborted" in message or uart is None or uart.protocol is None:
            reason = message.get("aborted", "unavailable")
            active.extra = {"registers": [], "skipped": reason}
            return
        extra = extra_registers(message["survey"], uart.protocol, uart.polled_registers)
        uart.async_set_extra(extra)
        active.extra = {
            "registers": [f"{register:02X}" for register in uart.extra],
            "interval_s": EXTRA_INTERVAL_S,
        }

    def _recording(self, active: _Active) -> dict[str, Any]:
        return {
            "started": active.started.isoformat(),
            "minutes": active.minutes,
            "goals_wanted": _wanted(active),
            "extra": active.extra,
        }

    async def _async_write_head(self, active: _Active) -> None:
        if active.head is not None:
            return
        integration = await async_get_integration(self.hass, DOMAIN)
        active.head = _head(
            device_info(self.entry, str(integration.version)),
            active.started,
            self._recording(active),
        )
        await self._async_flush(active)

    @callback
    def _on_lines(self, lines: list[Line]) -> None:
        active = self.active
        if active is None:
            return
        for line in lines:
            active.buffer.append(
                json.dumps(line, ensure_ascii=False, separators=(",", ":"))
            )
        active.item["lines"] += len(lines)
        self._follow_state(active)
        self._notify_later()

    @callback
    def _follow_state(self, active: _Active) -> None:
        """Count the contents, note a lost master and follow the goals."""
        if self.active is not active:
            return
        if master_status(self.entry)["master"] is False:
            active.item["master"] = False
        runtime = self.entry.runtime_data
        can = runtime.can
        uart = runtime.uart
        state = pump_state(
            {key: can.state(key) for key in _CAN_KEYS} if can else None,
            {key: uart.state(key) for key in _UART_KEYS} if uart else None,
        )
        now = dt_util.utcnow().timestamp()
        active.contents.update(state, now)
        goals = active.goals
        if goals is None:
            return
        goals.update(state, now)
        if goals.finished(now):
            self.hass.async_create_task(
                self.async_stop(COMPLETE), f"{DOMAIN} recording complete"
            )

    @callback
    def _on_flush(self, _now: Any) -> None:
        if (active := self.active) is not None:
            self._follow_state(active)
            self.hass.async_create_task(
                self._async_flush(active), f"{DOMAIN} recording flush"
            )

    async def _async_flush(self, active: _Active, *, final: bool = False) -> None:
        """Write the head and the lines so far; the lines wait for the head.

        The final flush closes the part file for further writes.
        """
        async with self._lock:
            if active.closed or active.head is None:
                return
            text = active.head
            active.head = ""
            for line in active.buffer:
                text += (",\n" if active.wrote_line else "\n") + line
                active.wrote_line = True
            active.buffer = []
            if text:
                await self.hass.async_add_executor_job(_append, active.part, text)
            if final:
                active.closed = True
            self._save_later()
        if final or self.active is not active:
            return
        await self.async_refresh_disk()
        if self._disk_full():
            _LOGGER.warning(
                "Recording stopped: less than %d MB free on the disk",
                MIN_FREE // 1024 // 1024,
            )
            await self.async_stop(DISK_FULL)

    @callback
    def _on_end(self, _now: Any) -> None:
        self.hass.async_create_task(self.async_stop(DONE), f"{DOMAIN} recording end")

    async def async_stop(self, reason: str = STOPPED) -> None:
        """End the running recording and keep its file."""
        active = self.active
        if active is None:
            return
        self.active = None
        for unsub in active.unsubs:
            unsub()
        uart = self.entry.runtime_data.uart
        if (
            uart is not None
            and uart.survey is not None
            and uart.survey_listener == self._on_survey
        ):
            uart.async_cancel_survey()
        if uart is not None and uart.extra:
            uart.async_clear_extra()
        if active.extra is None:
            active.extra = {"registers": [], "skipped": "cancelled"}
        if active.head is None:
            integration = await async_get_integration(self.hass, DOMAIN)
            active.head = _head(
                device_info(self.entry, str(integration.version)),
                active.started,
                self._recording(active),
            )
        await self._async_flush(active, final=True)
        item = active.item
        active.contents.update(PumpState(), dt_util.utcnow().timestamp())
        tail: dict[str, Any] = {
            "contents": active.contents.status(),
            "master": item["master"],
        }
        item["contents"] = tail["contents"]
        if active.goals is not None:
            item["goals"] = tail["goals"] = active.goals.status()
        item["size"] = await self.hass.async_add_executor_job(
            _finish, active.part, self.file(item["id"]), tail
        )
        item["ended"] = dt_util.utcnow().replace(microsecond=0).isoformat()
        item["reason"] = reason
        await self._store.async_save(self._data())
        await self.async_refresh_disk()
        self._notify()
        if (store := self.entry.runtime_data.debug_store) is not None:
            store.async_notify()

    async def async_save_store(self, store: DebugStore) -> dict[str, Any]:
        """Keep the live data store of the debug panel as a finished recording."""
        if store.source != LIVE:
            raise RecordingError("not_live")
        if self.active is not None:
            raise RecordingError("busy")
        keys = store.keys()
        if not keys["lines"]:
            raise RecordingError("empty")
        await self.async_refresh_disk()
        if self._disk_full():
            self._notify()
            raise RecordingError(DISK_FULL)
        now = dt_util.utcnow().replace(microsecond=0)
        started = dt_util.utc_from_timestamp(keys["first"] / 1000).replace(
            microsecond=0
        )
        recording_id = now.strftime("%Y%m%dT%H%M%SZ")
        if self.find(recording_id) is not None:
            raise RecordingError("busy")
        minutes = max(1, round((now - started).total_seconds() / 60))
        head = {
            "format": LOG_FORMAT,
            "version": LOG_VERSION,
            "exported": now.isoformat(),
            "recording": {
                "started": started.isoformat(),
                "minutes": minutes,
                "goals_wanted": [],
                "saved": True,
            },
            "device": store.device,
        }
        size = await store.async_write_log(
            self.file(recording_id), head, {"contents": None, "master": None}
        )
        item: dict[str, Any] = {
            "id": recording_id,
            "started": started.isoformat(),
            "ends": now.isoformat(),
            "minutes": minutes,
            "goals_wanted": [],
            "buses": keys["buses"],
            "lines": keys["lines"],
            "master": None,
            "contents": None,
            "ended": now.isoformat(),
            "reason": SAVED,
            "size": size,
        }
        self.items.append(item)
        await self._store.async_save(self._data())
        await self.async_refresh_disk()
        self._notify()
        return item

    async def async_delete(self, recording_id: str) -> None:
        """Delete a finished recording and its file."""
        item = self.find(recording_id)
        if item is None:
            raise RecordingError("not_found")
        if item.get("ended") is None:
            raise RecordingError("active")
        await self.hass.async_add_executor_job(
            _remove, self.file(recording_id), self._part(recording_id)
        )
        self.items.remove(item)
        await self._store.async_save(self._data())
        await self.async_refresh_disk()
        self._notify()


class RecordingView(HomeAssistantView):
    """Download of a finished recording (administrators only)."""

    url = f"/api/{DOMAIN}/recordings/{{recording_id}}"
    name = f"api:{DOMAIN}:recording"
    requires_auth = True

    async def get(self, request: web.Request, recording_id: str) -> web.StreamResponse:
        """Return the compressed log file of a recording."""
        if not request[KEY_HASS_USER].is_admin:
            return web.Response(status=401)
        hass = request.app[KEY_HASS]
        entries: list[DaikinConfigEntry] = hass.config_entries.async_loaded_entries(
            DOMAIN
        )
        if not entries or not ID_PATTERN.match(recording_id):
            return web.Response(status=404)
        recordings = entries[0].runtime_data.recordings
        item = recordings.find(recording_id) if recordings else None
        if recordings is None or item is None:
            return web.Response(status=404)
        if item.get("ended") is None:
            return web.Response(status=409)
        path = recordings.file(recording_id)
        if not await hass.async_add_executor_job(path.exists):
            return web.Response(status=404)
        return web.FileResponse(
            path,
            headers={
                "Content-Disposition": (
                    f'attachment; filename="daikin-recording-{recording_id}.json.gz"'
                ),
                "Content-Type": "application/gzip",
            },
        )
