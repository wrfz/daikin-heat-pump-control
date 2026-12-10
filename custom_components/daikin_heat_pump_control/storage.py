"""Stored state: CAN writes and defrost switch, COP wait, panel, migration and UART survey."""

from collections import Counter
from collections.abc import Callable
from datetime import date, datetime
from typing import Any, Final, TypedDict, cast

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import DOMAIN

STORAGE_VERSION: Final = 1
SAVE_DELAY: Final = 10.0


class _StoredData(TypedDict):
    # The defrost switch as the user set it, None while never set.
    defrost_switch: bool | None
    # Operating mode the defrost optimization returns to, None: none.
    defrost_saved_mode: str | None
    writes: list[list[str]]


class CanStorage:
    """Times of the writes of the current day, the defrost switch, time programs.

    The weeks of the time programs (as last read) have their own file: they
    change often while they are read and would delay the other saves.
    """

    def __init__(self, hass: HomeAssistant, entry_id: str) -> None:
        """Initialize the storage of a config entry."""
        self._store: Store[_StoredData] = Store(
            hass, STORAGE_VERSION, f"{DOMAIN}.{entry_id}"
        )
        self._programs_store: Store[dict[str, Any]] = Store(
            hass, STORAGE_VERSION, f"{DOMAIN}.{entry_id}.time_programs"
        )
        self.defrost_switch: bool | None = None
        self.defrost_saved_mode: str | None = None
        self._writes: list[tuple[datetime, str]] = []
        self.time_programs: dict[str, Any] = {}

    async def async_load(self) -> None:
        """Load the stored state."""
        programs = await self._programs_store.async_load()
        self.time_programs = programs if isinstance(programs, dict) else {}
        data = await self._store.async_load()
        if data is None:
            return
        stored = cast(dict[str, Any], data)
        if "defrost_switch" in stored:
            switch = stored["defrost_switch"]
            self.defrost_switch = switch if isinstance(switch, bool) else None
        else:
            # Earlier versions kept off also when it was never set.
            self.defrost_switch = True if stored.get("optimized_defrosting") else None
        saved = stored.get("defrost_saved_mode")
        self.defrost_saved_mode = saved if isinstance(saved, str) else None
        self._writes = [
            (time, str(item[1]))
            for item in data.get("writes", [])
            if isinstance(item, list)
            and len(item) == 2
            and (time := dt_util.parse_datetime(item[0])) is not None
        ]
        self._prune()

    def _data(self) -> _StoredData:
        return {
            "defrost_switch": self.defrost_switch,
            "defrost_saved_mode": self.defrost_saved_mode,
            "writes": [[time.isoformat(), key] for time, key in self._writes],
        }

    def _save(self) -> None:
        self._store.async_delay_save(self._data, SAVE_DELAY)

    async def async_remove(self) -> None:
        """Remove the stored state."""
        await self._store.async_remove()
        await self._programs_store.async_remove()

    def _today(self) -> date:
        return dt_util.now().date()

    def _prune(self) -> None:
        today = self._today()
        self._writes = [
            (time, key)
            for time, key in self._writes
            if dt_util.as_local(time).date() == today
        ]

    def set_defrost_switch(self, on: bool) -> None:
        """Store the state of the defrost switch as the user set it."""
        if on != self.defrost_switch:
            self.defrost_switch = on
            self._save()

    def set_defrost_saved_mode(self, mode: str) -> None:
        """Store the mode the defrost optimization returns to (standby: none)."""
        stored = None if mode == "standby" else mode
        if stored != self.defrost_saved_mode:
            self.defrost_saved_mode = stored
            self._save()

    def set_time_programs(self, programs: dict[str, Any]) -> None:
        """Store the weeks of the time programs as last read."""
        if programs != self.time_programs:
            self.time_programs = programs
            self._programs_store.async_delay_save(
                lambda: self.time_programs, SAVE_DELAY
            )

    def record_write(self, key: str) -> None:
        """Record a write sent to the heat pump."""
        self._prune()
        self._writes.append((dt_util.utcnow(), key))
        self._save()

    def writes_today(self) -> int:
        """Return the number of writes of the current day."""
        self._prune()
        return len(self._writes)

    def writes_by_key(self) -> dict[str, int]:
        """Return the writes of the current day per value."""
        self._prune()
        return dict(sorted(Counter(key for _, key in self._writes).items()))

    def diagnostics(self) -> dict[str, Any]:
        """Return the stored state."""
        return {
            "defrost_switch": self.defrost_switch,
            "writes_today": self.writes_by_key(),
        }


class DefrostStorage:
    """The log of the defrosts (logic/defrost_stats.py)."""

    def __init__(self, hass: HomeAssistant, entry_id: str) -> None:
        """Initialize the storage of a config entry."""
        self._store: Store[dict[str, Any]] = Store(
            hass, STORAGE_VERSION, f"{DOMAIN}.{entry_id}.defrosts"
        )
        self.data: dict[str, Any] = {}

    async def async_load(self) -> None:
        """Load the stored log."""
        data = await self._store.async_load()
        self.data = data if isinstance(data, dict) else {}

    def save(self, data: dict[str, Any]) -> None:
        """Store the log after a short delay."""
        self.data = data
        self._store.async_delay_save(lambda: self.data, SAVE_DELAY)

    async def async_remove(self) -> None:
        """Remove the stored log."""
        await self._store.async_remove()


class CopStorage:
    """The wait of COP and EER after a start (logic/cop.py), kept over a restart.

    Written after a change of the wait and, with the current time, when Home
    Assistant stops or the entry is unloaded.
    """

    def __init__(self, hass: HomeAssistant, entry_id: str) -> None:
        """Initialize the storage of a config entry."""
        self._store: Store[dict[str, Any]] = Store(
            hass, STORAGE_VERSION, f"{DOMAIN}.{entry_id}.cop"
        )
        self.data: dict[str, Any] | None = None
        self._state: Callable[[], dict[str, Any] | None] = lambda: self.data

    async def async_load(self) -> None:
        """Load the stored state."""
        data = await self._store.async_load()
        hold = data.get("hold") if isinstance(data, dict) else None
        self.data = hold if isinstance(hold, dict) else None

    def follow(self, state: Callable[[], dict[str, Any] | None]) -> None:
        """Take the state to store from `state` when writing."""
        self._state = state

    def changed(self) -> None:
        """Store the state after a short delay."""
        self._store.async_delay_save(self._data, SAVE_DELAY)

    async def async_save(self) -> None:
        """Store the current state now."""
        await self._store.async_save(self._data())

    def _data(self) -> dict[str, Any]:
        return {"hold": self._state()}

    async def async_remove(self) -> None:
        """Remove the stored state."""
        await self._store.async_remove()


class _PanelData(TypedDict):
    config: dict[str, Any]


class PanelStorage:
    """Appearance of the panel, shared by all users."""

    def __init__(self, hass: HomeAssistant, entry_id: str) -> None:
        """Initialize the storage of a config entry."""
        self._store: Store[_PanelData] = Store(
            hass, STORAGE_VERSION, f"{DOMAIN}.{entry_id}.panel"
        )
        self.config: dict[str, Any] = {}

    async def async_load(self) -> None:
        """Load the stored appearance."""
        data = await self._store.async_load()
        if data is not None and isinstance(data.get("config"), dict):
            self.config = data["config"]

    async def async_save(self, config: dict[str, Any]) -> None:
        """Store a new appearance."""
        self.config = config
        await self._store.async_save({"config": config})

    async def async_remove(self) -> None:
        """Remove the stored appearance."""
        await self._store.async_remove()


class _MigrationData(TypedDict):
    captured: dict[str, dict[str, str]]
    done: bool


class MigrationStorage:
    """Previous entities found while the previous firmware ran, and the import state."""

    def __init__(self, hass: HomeAssistant, entry_id: str) -> None:
        """Initialize the storage of a config entry."""
        self._store: Store[_MigrationData] = Store(
            hass, STORAGE_VERSION, f"{DOMAIN}.{entry_id}.migration"
        )
        # Bus -> previous entity id -> key of the value.
        self.captured: dict[str, dict[str, str]] = {}
        self.done = False

    async def async_load(self) -> None:
        """Load the stored state."""
        data = await self._store.async_load()
        if data is None:
            return
        captured = data.get("captured")
        if isinstance(captured, dict):
            self.captured = {
                bus: dict(entities)
                for bus, entities in captured.items()
                if isinstance(entities, dict)
            }
        self.done = data.get("done") is True

    async def async_capture(self, bus: str, entities: dict[str, str]) -> bool:
        """Remember previous entities of a bus; return True if any is new."""
        known = self.captured.setdefault(bus, {})
        new = {k: v for k, v in entities.items() if known.get(k) != v}
        if not new:
            return False
        known.update(new)
        await self._save()
        return True

    async def async_set_done(self) -> None:
        """Note that the statistics were taken over."""
        self.done = True
        await self._save()

    async def _save(self) -> None:
        await self._store.async_save({"captured": self.captured, "done": self.done})

    async def async_remove(self) -> None:
        """Remove the stored state."""
        await self._store.async_remove()


class SurveyStorage:
    """Result of the last survey of the UART registers."""

    def __init__(self, hass: HomeAssistant, entry_id: str) -> None:
        """Initialize the storage of a config entry."""
        self._store: Store[dict[str, Any]] = Store(
            hass, STORAGE_VERSION, f"{DOMAIN}.{entry_id}.survey"
        )
        self.survey: dict[str, Any] | None = None

    async def async_load(self) -> None:
        """Load the stored survey."""
        data = await self._store.async_load()
        if isinstance(data, dict) and isinstance(data.get("registers"), dict):
            self.survey = data

    async def async_save(self, survey: dict[str, Any]) -> None:
        """Store a finished survey."""
        self.survey = survey
        await self._store.async_save(survey)

    async def async_remove(self) -> None:
        """Remove the stored survey."""
        await self._store.async_remove()
