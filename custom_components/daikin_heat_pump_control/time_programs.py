"""Time programs of the RoCon controller: read, follow, write and the clock.

The weeks are read only when needed: once all values were asked after the
start and then every hour while an entity of a program is enabled, when the
panel shows them and the week is older than 10 minutes, and the days a write
changed. A program is read in one go, before the polling. Frames of other bus
partners (the control panel reading or changing a program) keep them current
without own requests. The weeks last read are stored and shown right after a
restart.
"""

from collections.abc import Callable, Iterable
from datetime import datetime, timedelta
import logging
import time
from typing import TYPE_CHECKING, Any, Final

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers.event import (
    async_track_time_change,
    async_track_time_interval,
)
from homeassistant.util import dt as dt_util

from .bridge.protocol import CanFrame
from .can.protocol import PANEL_ID, addressed_id
from .can.table import CAN_VALUES_BY_KEY, SYSTEM_TIME_PARTS
from .const import DOMAIN
from .logic.derived import system_time
from .logic.time_programs import (
    ANSWER,
    CODE_DAYS,
    CYCLES,
    DAY_CODES,
    DAY_KEYS,
    DAYS,
    PROGRAMS,
    WRITE,
    Cycle,
    DayCycles,
    InvalidCycles,
    check,
    decode,
    format_cycle,
    parse,
    parse_time,
    read_frame,
    running,
    write_frame,
)

if TYPE_CHECKING:
    from .coordinator import CanCoordinator

_LOGGER = logging.getLogger(__name__)

# Key of the coordinator listeners told about every change of the programs.
TIME_PROGRAMS: Final = "time_programs"
REFRESH_INTERVAL: Final = timedelta(hours=1)
# The panel reads a week again when it is older than this (s).
VIEW_MAX_AGE: Final = 600.0
CLOCK_MAX_AGE: Final = 3600.0

_UNREAD: Final = object()


def entity_key(program: str) -> str:
    """Return the key of the entity of a program."""
    return f"time_program_{program}"


ENTITY_KEYS: Final = tuple(entity_key(key) for key in PROGRAMS)


def cycles_from_text(cycles: Iterable[Any]) -> list[Cycle]:
    """Return cycles given as ["HH:MM", "HH:MM"] or None."""
    result: list[Cycle] = []
    for cycle in cycles:
        if cycle is None:
            result.append(None)
            continue
        start, end = cycle
        result.append((parse_time(str(start)), parse_time(str(end))))
    return result


class TimePrograms:
    """The five time programs of a CAN bus and the clock of the controller."""

    def __init__(
        self,
        coordinator: CanCoordinator,
        active: Iterable[str],
        notify: Callable[[Iterable[str]], None],
    ) -> None:
        """Initialize for the programs whose entity is enabled."""
        self.coordinator = coordinator
        self.hass: HomeAssistant = coordinator.hass
        enabled = set(active)
        self.active = [key for key in PROGRAMS if key in enabled]
        self._notify = notify
        self._cycles: dict[str, list[list[object]]] = {
            key: [[_UNREAD] * CYCLES for _ in range(DAYS)] for key in PROGRAMS
        }
        self._read_at: dict[str, float] = {}
        # Cycles seen on the bus since the start; the stored ones count as old.
        self._seen: dict[str, set[tuple[int, int]]] = {key: set() for key in PROGRAMS}
        self.present: dict[str, bool | None] = dict.fromkeys(PROGRAMS)
        self.offset_minutes: int | None = None
        self._clock_at: float | None = None
        self._running: dict[str, bool | None] = {}
        self._busy = False
        self._pending: set[str] = set()
        self._pending_clock = False
        self._load(coordinator.storage.time_programs)

    def _load(self, stored: dict[str, Any]) -> None:
        """Take the weeks stored at the last read; they count as old."""
        for key in PROGRAMS:
            item = stored.get(key)
            if not isinstance(item, dict):
                continue
            present = item.get("present")
            self.present[key] = present if isinstance(present, bool) else None
            days = item.get("days")
            if not isinstance(days, list) or len(days) != DAYS:
                continue
            for index, day in enumerate(days):
                if isinstance(day, list) and len(day) == CYCLES:
                    self._cycles[key][index] = [
                        (int(cycle[0]), int(cycle[1]))
                        if isinstance(cycle, list) and len(cycle) == 2
                        else None
                        for cycle in day
                    ]

    def _store(self) -> None:
        self.coordinator.storage.set_time_programs(
            {
                key: {
                    "present": self.present[key],
                    "days": [
                        None if day is None else [list(c) if c else None for c in day]
                        for day in self.week(key)
                    ],
                }
                for key in PROGRAMS
            }
        )

    # -------------------------------------------------------------- state

    def now(self) -> datetime:
        """Return the time of the controller (HA time until its clock is read)."""
        return dt_util.now() + timedelta(minutes=self.offset_minutes or 0)

    def week(self, key: str) -> list[DayCycles | None]:
        """Return the cycles of each day, None for a day not read completely."""
        days: list[DayCycles | None] = []
        for cycles in self._cycles[key]:
            if any(cycle is _UNREAD for cycle in cycles):
                days.append(None)
            else:
                first, second, third = cycles
                days.append((first, second, third))  # type: ignore[arg-type]
        return days

    def complete(self, key: str) -> bool:
        """Return True once every day of a program was read."""
        return all(day is not None for day in self.week(key))

    def running(self, key: str) -> bool | None:
        """Return True while a cycle of today runs, None while not known."""
        now = self.now()
        day = self.week(key)[now.weekday()]
        if day is None or self.present[key] is not True:
            return None
        return running(day, now.hour * 60 + now.minute)

    def attributes(self, key: str) -> dict[str, list[str | None] | None]:
        """Return the week as entity attributes: day -> three cycles."""
        return {
            DAY_KEYS[index]: None
            if day is None
            else [format_cycle(cycle) for cycle in day]
            for index, day in enumerate(self.week(key))
        }

    def state(self) -> dict[str, Any]:
        """Return everything the panel shows."""
        return {
            "master": self.coordinator.master,
            "available": self.coordinator.available,
            "offset_minutes": self.offset_minutes,
            "now": self.now().isoformat(),
            "programs": {
                key: {
                    "present": self.present[key],
                    "days": [
                        None if day is None else [list(c) if c else None for c in day]
                        for day in self.week(key)
                    ],
                }
                for key in PROGRAMS
            },
        }

    # ------------------------------------------------------------ frames

    @callback
    def handle_frame(self, frame: CanFrame) -> set[str]:
        """Take a cycle of a received frame; return the changed listener keys.

        Answers of the program's node give single days (an answer to a block
        is its first day only). Writes of the control panel set all days of
        their block, as the controller does.
        """
        cycle = parse(frame.data)
        if cycle is None:
            return set()
        program = cycle.program
        kind = frame.data[0] & 0x0F
        if kind == ANSWER and frame.can_id == program.node:
            if cycle.missing:
                return self._set_present(program.key, False)
            if cycle.day > DAYS:
                return set()
            changed = self._set_present(program.key, True)
            return changed | self._set(
                program.key, (cycle.day,), cycle.cycle, decode(cycle.value)
            )
        if (
            kind == WRITE
            and frame.can_id == PANEL_ID
            and addressed_id(frame.data) == program.node
        ):
            return self._set(
                program.key, CODE_DAYS[cycle.day], cycle.cycle, decode(cycle.value)
            )
        return set()

    def _set_present(self, key: str, present: bool) -> set[str]:
        if self.present[key] == present:
            return set()
        self.present[key] = present
        self._store()
        return {entity_key(key), TIME_PROGRAMS}

    def _set(self, key: str, days: Iterable[int], index: int, cycle: Cycle) -> set[str]:
        changed = False
        for day in days:
            self._seen[key].add((day, index))
            cycles = self._cycles[key][day - 1]
            if cycles[index] is _UNREAD or cycles[index] != cycle:
                cycles[index] = cycle
                changed = True
        if len(self._seen[key]) == DAYS * CYCLES and key not in self._read_at:
            self._read_at[key] = time.monotonic()
        if not changed:
            return set()
        self._store()
        return {entity_key(key), TIME_PROGRAMS}

    # ------------------------------------------------------------- timers

    @callback
    def async_start(self) -> CALLBACK_TYPE:
        """Read the programs of enabled entities every hour (first: async_startup)."""
        unsubs: list[CALLBACK_TYPE] = [
            async_track_time_change(self.hass, self._handle_minute, second=0)
        ]
        if self.active:
            unsubs.append(
                async_track_time_interval(
                    self.hass, self._handle_refresh, REFRESH_INTERVAL
                )
            )

        @callback
        def _stop() -> None:
            for unsub in unsubs:
                unsub()

        return _stop

    @callback
    def _handle_refresh(self, _now: datetime) -> None:
        self.async_request(self.active, max_age=0.0, clock=True)

    @callback
    def async_startup(self) -> None:
        """Every value was asked once after the start: read what is enabled."""
        if self.active:
            self.async_request(self.active, max_age=0.0, clock=True)
        else:
            self.async_resume()

    @callback
    def _handle_minute(self, _now: datetime) -> None:
        changed = set()
        for key in self.active:
            state = self.running(key)
            if self._running.get(key) != state:
                self._running[key] = state
                changed.add(entity_key(key))
        if changed:
            self._notify(changed)

    # ------------------------------------------------------------- reading

    @callback
    def async_request(
        self, keys: Iterable[str], *, max_age: float, clock: bool = False
    ) -> None:
        """Read the programs older than `max_age` s (and the clock) in the background."""
        now = time.monotonic()
        for key in keys:
            read_at = self._read_at.get(key)
            if max_age == 0 or read_at is None or now - read_at > max_age:
                self._pending.add(key)
        if clock and (
            self._clock_at is None
            or now - self._clock_at > CLOCK_MAX_AGE
            or max_age == 0
        ):
            self._pending_clock = True
        self.async_resume()

    @callback
    def async_resume(self) -> None:
        """Start the pending reads once the bus can be used by this instance."""
        if self._busy or not (self._pending or self._pending_clock):
            return
        if not (self.coordinator.available and self.coordinator.master):
            return
        self._busy = True
        self.coordinator.channel.node.entry.async_create_background_task(
            self.hass, self._async_read_pending(), f"{DOMAIN} time programs"
        )

    @callback
    def async_view(self) -> None:
        """Read what the panel shows when it is older than 10 minutes."""
        self.async_request(PROGRAMS, max_age=VIEW_MAX_AGE, clock=True)

    async def _async_read_pending(self) -> None:
        try:
            while self._pending or self._pending_clock:
                if self._pending_clock:
                    self._pending_clock = False
                    await self._async_read_clock()
                    continue
                key = min(self._pending, key=list(PROGRAMS).index)
                self._pending.discard(key)
                await self._async_read_program(key)
        except HomeAssistantError as err:
            _LOGGER.debug("Reading the time programs stopped: %s", err)
            self._pending.clear()
            self._pending_clock = False
        finally:
            self._busy = False

    async def _async_read_program(self, key: str) -> None:
        """Read the first cycle (does the program exist?), then the rest in one go."""
        program = PROGRAMS[key]
        self._read_at.pop(key, None)
        self._seen[key].clear()
        first = await self.coordinator.async_send_raw(read_frame(program, 1, 0))
        if first is None:
            # Not answered at all: the controller does not have it.
            self._notify(self._set_present(key, False))
        if self.present[key] is False:
            self._read_at[key] = time.monotonic()
            return
        await self.coordinator.async_read_raw(
            [
                read_frame(program, day, index)
                for day in range(1, DAYS + 1)
                for index in range(CYCLES)
                if (day, index) != (1, 0)
            ]
        )
        self._read_at[key] = time.monotonic()

    async def _async_read_clock(self) -> None:
        parts: dict[str, object] = {}
        for part in SYSTEM_TIME_PARTS:
            value = CAN_VALUES_BY_KEY[part]
            answer = await self.coordinator.async_send_raw(value.command)
            if answer is None or (decoded := value.decode(answer.data)) is None:
                return
            parts[part] = decoded.state
        clock = system_time(parts, dt_util.get_default_time_zone())
        if clock is None:
            return
        offset = round((clock - dt_util.now()).total_seconds() / 60)
        self._clock_at = time.monotonic()
        if offset != self.offset_minutes:
            self.offset_minutes = offset
            self._notify((TIME_PROGRAMS, *ENTITY_KEYS))

    # ------------------------------------------------------------- writing

    async def async_set(self, key: str, days: str, cycles: Iterable[Any]) -> None:
        """Write the three cycles of a day or block and wait for the read-back."""
        program = PROGRAMS.get(key)
        code = DAY_CODES.get(days)
        if program is None or code is None:
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="time_program_unknown",
                translation_placeholders={"program": key, "days": days},
            )
        try:
            wanted = check(cycles_from_text(cycles))
        except InvalidCycles as err:
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key=err.code,
                translation_placeholders={"value": err.value},
            ) from err
        self.coordinator.check_master()
        if self.present[key] is False:
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="time_program_missing",
                translation_placeholders={"program": key},
            )
        week = self.week(key)
        if all(week[day - 1] == wanted for day in CODE_DAYS[code]):
            return
        name = entity_key(key)
        for index, cycle in enumerate(wanted):
            await self.coordinator.async_send_raw(
                write_frame(program, code, index, cycle), name
            )
            answer = await self.coordinator.async_send_raw(
                read_frame(program, code, index)
            )
            if answer is None:
                raise HomeAssistantError(
                    translation_domain=DOMAIN,
                    translation_key="write_not_confirmed",
                    translation_placeholders={"key": name},
                )
            actual = decode(answer.data[5:7])
            if actual != cycle:
                raise HomeAssistantError(
                    translation_domain=DOMAIN,
                    translation_key="write_rejected",
                    translation_placeholders={
                        "key": name,
                        "value": format_cycle(cycle) or "--:--",
                        "actual": format_cycle(actual) or "--:--",
                    },
                )
        changed: set[str] = set()
        for index, cycle in enumerate(wanted):
            changed |= self._set(key, CODE_DAYS[code], index, cycle)
        self._notify(changed)
        # what the controller made of the block
        self.async_request((key,), max_age=0.0)
