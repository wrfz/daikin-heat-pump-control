"""State of the CAN values, their distribution to the entities and writing."""

import asyncio
from collections import defaultdict
from collections.abc import Iterable, Mapping
from datetime import datetime
import logging
import math
from typing import TYPE_CHECKING, Any, Final

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.event import async_call_later, async_track_time_change
from homeassistant.util import dt as dt_util

from .bridge.node import CanChannel
from .bridge.protocol import CanExchangeResult, CanFrame
from .can.protocol import FRAME_LENGTH, PANEL_ID, Kind, frame_kind, register_of
from .can.scheduler import RAW, CanScheduler, Done, Job, Outcome
from .can.table import (
    CAN_VALUES,
    CAN_VALUES_BY_KEY,
    SOFTWARE_PARTS,
    SYSTEM_TIME_PARTS,
    CanValue,
    Decoded,
    Group,
    Platform,
    StateValue,
)
from .const import (
    CONF_GROUP_INTERVAL_PREFIX,
    CONF_MAX_SPREAD_TVBH_TR,
    CONF_MAX_SPREAD_TVBH_TV,
    CONF_SCAN_INTERVAL,
    CONF_TR_OFFSET,
    CONF_TV_OFFSET,
    CONF_TVBH_OFFSET,
    DEFAULT_MAX_SPREAD,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
    TV_MAX_POLL_INTERVAL,
    Bus,
)
from .debug import (
    RX,
    TX,
    BusLog,
    LineBuilder,
    entity_name_key,
    format_state,
    value_entry,
)
from .logic.defrost import ANTIFREEZE_OFF, STANDBY, SUMMER, DefrostOptimizer
from .logic.derived import WindowMax, controller_software, system_time
from .logic.errors import ErrorSettings
from .logic.time_programs import PROGRAMS as TIME_PROGRAM_PROGRAMS
from .settings import (
    PANEL,
    PANEL_WINDOW_MS,
    RAW_WINDOW_MS,
    UNKNOWN,
    ChangeLog,
    ChangeSource,
    same_state,
    setting_keys,
)
from .storage import CanStorage
from .time_programs import TIME_PROGRAMS, TimePrograms

if TYPE_CHECKING:
    from .water import WaterSide

_LOGGER = logging.getLogger(__name__)

TV: Final = "tv"
TV_MAX: Final = "tv_max"
SYSTEM_TIME: Final = "system_time"
CONTROLLER_SOFTWARE: Final = "controller_software"
ERROR_CODE: Final = "error_code"
OPERATING_STATE: Final = "mode_of_operating"
OPERATING_MODE: Final = "operating_mode"
ANTIFREEZE: Final = "temperature_antifreeze"
HOT_WATER_SETPOINT: Final = "target_hot_water_temperature_1"
OPTIMIZED_DEFROSTING: Final = "optimized_defrosting"
DHW_RUN: Final = "dhw_run"
WRITES_TODAY: Final = "writes_today"
# Repair issue: the defrost optimization is on, the antifreeze temperature not off.
ISSUE_DEFROST_ANTIFREEZE: Final = "defrost_antifreeze"

DHW_RUN_TEMPERATURE: Final = 70.0
# Upper limit for a write including the wait in the queue.
WRITE_TIMEOUT: Final = 30.0
# Upper limit for the wait until every setting is known.
SETTINGS_READ_TIMEOUT: Final = 60.0
# Sources of the writes of the logic.
DEFROST_SOURCE: Final = ChangeSource(source="integration", reason="defrost")
HOT_WATER_SOURCE: Final = ChangeSource(source="integration", reason="hot_water")
RAW_SOURCE: Final = ChangeSource(source="integration", reason="raw")


class SettingsReadTimeout(HomeAssistantError):
    """Not every setting was read in time."""

    def __init__(self, missing: list[str]) -> None:
        """Initialize with the keys of the settings without a value."""
        super().__init__(f"No answer for {', '.join(missing)}")
        self.missing = missing


type CanState = float | bool | str | datetime | None

# Entities of the time programs (time_programs.py).
TIME_PROGRAM_ENTITIES: Final = tuple(
    f"time_program_{key}" for key in TIME_PROGRAM_PROGRAMS
)
# Computed entities that are disabled by default.
COMPUTED_DISABLED_BY_DEFAULT: Final = frozenset({SYSTEM_TIME, *TIME_PROGRAM_ENTITIES})

# Values the extra entities need.
EXTRA_INPUTS: Final[dict[str, tuple[str, ...]]] = {
    OPTIMIZED_DEFROSTING: (OPERATING_MODE, OPERATING_STATE, ANTIFREEZE),
    DHW_RUN: (HOT_WATER_SETPOINT,),
}


def computed_keys() -> list[str]:
    """Return the keys of the computed and extra entities of the CAN device."""
    return [
        SYSTEM_TIME,
        CONTROLLER_SOFTWARE,
        OPTIMIZED_DEFROSTING,
        DHW_RUN,
        WRITES_TODAY,
        *TIME_PROGRAM_ENTITIES,
    ]


def entity_defaults() -> dict[str, bool]:
    """Return the key of every CAN entity and whether it is enabled by default."""
    defaults = {
        value.key: value.enabled_default
        for value in CAN_VALUES
        if value.platform is not Platform.INTERNAL
    }
    defaults.update(
        {key: key not in COMPUTED_DISABLED_BY_DEFAULT for key in computed_keys()}
    )
    return defaults


def group_option(group: Group) -> str:
    """Return the option key of a group interval."""
    return f"{CONF_GROUP_INTERVAL_PREFIX}{group}"


def polling_intervals(options: Mapping[str, Any]) -> dict[str, float]:
    """Return the polling interval in s of every CAN value."""
    default = float(options.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL))
    intervals: dict[str, float] = {}
    for value in CAN_VALUES:
        group = options.get(group_option(value.group))
        if value.platform is Platform.INTERNAL and value.interval is not None:
            # Internal values with their own interval keep it.
            intervals[value.key] = value.interval
        elif group is not None:
            intervals[value.key] = float(group)
        elif value.interval is not None:
            intervals[value.key] = value.interval
        else:
            intervals[value.key] = default
    return intervals


def error_settings(options: Mapping[str, Any]) -> ErrorSettings:
    """Return the settings of the checks of the system diagnosis."""
    return ErrorSettings(
        tv_offset=float(options.get(CONF_TV_OFFSET, 0.0)),
        tvbh_offset=float(options.get(CONF_TVBH_OFFSET, 0.0)),
        tr_offset=float(options.get(CONF_TR_OFFSET, 0.0)),
        max_spread_tvbh_tv=float(
            options.get(CONF_MAX_SPREAD_TVBH_TV, DEFAULT_MAX_SPREAD)
        ),
        max_spread_tvbh_tr=float(
            options.get(CONF_MAX_SPREAD_TVBH_TR, DEFAULT_MAX_SPREAD)
        ),
    )


def needed_values(active: Iterable[str]) -> set[str]:
    """Return the table keys to poll for the given active keys.

    The active keys are entity keys and the table keys other parts need (the
    water side). The software version is always polled: the head of the logs
    needs it.
    """
    active = set(active)
    needed = {key for key in active if key in CAN_VALUES_BY_KEY}
    needed.update(SOFTWARE_PARTS)
    if SYSTEM_TIME in active:
        needed.update(SYSTEM_TIME_PARTS)
    if TV_MAX in active:
        needed.add(TV)
    for key, inputs in EXTRA_INPUTS.items():
        if key in active:
            needed.update(inputs)
    return needed


def _entity_platform(platform: Platform) -> str | None:
    """Return the entity platform of a table value, None for internal values."""
    if platform is Platform.INTERNAL:
        return None
    return "sensor" if platform is Platform.ENUM else platform.value


def answer_values(frame: CanFrame) -> list[dict[str, str]]:
    """Return the table values a received frame carries, decoded as log values."""
    values: list[dict[str, str]] = []
    for value in CAN_VALUES:
        if not value.register.accepts(frame):
            continue
        decoded = value.decode(frame.data)
        text = (
            "—"
            if decoded is None
            else format_state(decoded.state, value.unit, value.precision)
        )
        name = entity_name_key(_entity_platform(value.platform), value.key)
        values.append(value_entry(value.key, name, text))
    return values


def _same(first: object, second: object) -> bool:
    if isinstance(first, float) and isinstance(second, float):
        return math.isclose(first, second, abs_tol=1e-6)
    return first == second


class CanCoordinator:
    """Poll the CAN values over a bridge channel, keep their states and write."""

    def __init__(
        self,
        hass: HomeAssistant,
        channel: CanChannel,
        *,
        active: Iterable[str],
        intervals: Mapping[str, float],
        storage: CanStorage,
        log: BusLog | None = None,
        values: Mapping[str, CanValue] = CAN_VALUES_BY_KEY,
        defrost_default: bool = False,
        omitted: frozenset[str] = frozenset(),
    ) -> None:
        """Initialize the coordinator for the given active keys.

        `active` holds the keys of the enabled entities and the table keys
        the water side needs; `tv_max` in it keeps the highest flow
        temperature for the water side. `values` are the values by key as
        this heat pump takes them when written (see `can_values`).
        `defrost_default` is the state of the defrost switch until the user
        sets it.
        """
        self.defrost_default = defrost_default
        self.hass = hass
        self.values = values
        self._log = log
        self._lines: LineBuilder | None = None
        self._overflows: int | None = None
        self.channel = channel
        self.storage = storage
        self.water: WaterSide | None = None
        active = set(active)
        needed = needed_values(active)
        poll_intervals = dict(intervals)
        self._tv_window: WindowMax | None = None
        self._tv_publish_ms = round(intervals[TV] * 1000)
        if TV_MAX in active:
            self._tv_window = WindowMax()
            poll_intervals[TV] = min(intervals[TV], TV_MAX_POLL_INTERVAL)
        # the settings; those not polled are read when a backup needs them
        self.setting_keys = setting_keys(values, omitted)
        self.scheduler = CanScheduler(
            (value for value in CAN_VALUES if value.key in needed),
            poll_intervals,
            passive=(
                value
                for value in CAN_VALUES
                if value.key in self.setting_keys and value.key not in needed
            ),
        )
        self.scheduler.on_lost = self._on_lost
        # values the indoor unit does not report: no entity
        self.omitted = omitted
        self._system_time = SYSTEM_TIME in active
        self._defrost = (
            DefrostOptimizer(storage.defrost_saved_mode, storage.set_defrost_saved_mode)
            if OPTIMIZED_DEFROSTING in active
            else None
        )
        self._states: dict[str, CanState] = {}
        self._raw: dict[str, int] = {}
        self._updated: dict[str, int] = {}
        self._listeners: dict[str, list[CALLBACK_TYPE]] = defaultdict(list)
        self._available = channel.available
        self._master = channel.node.master
        self._dashboard_views = 0
        self.time_programs = TimePrograms(
            self,
            (key for key in TIME_PROGRAM_PROGRAMS if f"time_program_{key}" in active),
            self._notify,
        )
        self.scheduler.extra = self.time_programs
        self.changes: ChangeLog | None = None
        self._settings = frozenset(self.setting_keys)
        self._settings_waiters: list[CALLBACK_TYPE] = []
        # source of a running write: key -> (wanted state, source)
        self._write_sources: dict[str, tuple[StateValue, ChangeSource]] = {}
        # heard writes of the control panel: key -> (time, state)
        self._panel_writes: dict[str, tuple[int, CanState]] = {}
        # raw frames of kind write: register -> time
        self._raw_writes: dict[tuple[int, ...], int] = {}

    @callback
    def async_add_dashboard_view(self) -> CALLBACK_TYPE:
        """Note a shown dashboard: its missing values go first, until removed."""
        self._dashboard_views += 1
        self.scheduler.dashboard_visible = True
        self.async_poke()

        @callback
        def _remove() -> None:
            self._dashboard_views -= 1
            self.scheduler.dashboard_visible = self._dashboard_views > 0

        return _remove

    @callback
    def async_poke(self) -> None:
        """Exchange now, so that a new request starts at once."""
        if self.channel.available and self.master:
            self.channel.async_request_exchange()

    @property
    def available(self) -> bool:
        """Return True while the bus can be used."""
        return self.channel.available

    @property
    def master(self) -> bool:
        """Return True while this instance may send to the heat pump."""
        return self.channel.node.master

    @property
    def optimized_defrosting(self) -> bool:
        """Return True while the switch of the defrost optimization is on."""
        switch = self.storage.defrost_switch
        return self.defrost_default if switch is None else switch

    @property
    def has_defrost_switch(self) -> bool:
        """Return True when the defrost optimization is set up."""
        return self._defrost is not None

    @property
    def defrost_saved_mode(self) -> str | None:
        """Return the mode the defrost optimization returns to (standby: none)."""
        return self._defrost.saved if self._defrost is not None else None

    @property
    def defrost_active(self) -> bool:
        """Return True while the optimization may switch to summer mode.

        It needs the antifreeze temperature off: with the antifreeze function
        the bypass does not open fully in summer mode.
        """
        return (
            self.optimized_defrosting and self._states.get(ANTIFREEZE) == ANTIFREEZE_OFF
        )

    def state(self, key: str) -> CanState:
        """Return the current state of a value."""
        return self._states.get(key)

    def raw(self, key: str) -> int | None:
        """Return the last raw value of a table value."""
        return self._raw.get(key)

    @callback
    def async_start(self) -> CALLBACK_TYPE:
        """Follow the exchanges, the availability of the channel and the day."""
        unsub_result = self.channel.async_add_listener(self._handle_result)
        unsub_node = self.channel.node.async_add_listener(self._handle_node)
        unsub_midnight = async_track_time_change(
            self.hass, self._handle_midnight, hour=0, minute=0, second=0
        )
        unsub_programs = self.time_programs.async_start()

        @callback
        def _stop() -> None:
            unsub_result()
            unsub_node()
            unsub_midnight()
            unsub_programs()

        return _stop

    @callback
    def async_add_listener(self, key: str, listener: CALLBACK_TYPE) -> CALLBACK_TYPE:
        """Register a listener for changes of a value."""
        self._listeners[key].append(listener)

        @callback
        def _remove() -> None:
            self._listeners[key].remove(listener)

        return _remove

    @callback
    def _notify(self, keys: Iterable[str]) -> None:
        for key in keys:
            for listener in list(self._listeners.get(key, ())):
                listener()

    @callback
    def _handle_midnight(self, _now: datetime) -> None:
        self._notify((WRITES_TODAY,))

    @callback
    def _handle_node(self) -> None:
        available = self.channel.available
        if self.master != self._master:
            self._master = self.master
            if not self._master and available:
                self.scheduler.release("another instance became the master")
            self._notify((TIME_PROGRAMS,))
            self.time_programs.async_resume()
        if available == self._available:
            return
        self._available = available
        if not available:
            self._reset()
        else:
            self.time_programs.async_resume()
        if self.water is not None:
            self.water.update()
        self._notify(list(self._listeners))

    def _reset(self) -> None:
        self.scheduler.reset()
        self._states.clear()
        self._raw.clear()
        self._updated.clear()
        if self._tv_window is not None:
            self._tv_window.reset()
        if self._defrost is not None:
            # the first values after reconnecting are not changes of the user
            self._defrost.resumed = False

    @callback
    def _handle_result(self, result: CanExchangeResult) -> None:
        clock = self.channel.clock
        now = clock.extend(result.now)
        lines = self._lines = (
            self._log.builder(Bus.CAN, now) if self._log is not None else None
        )
        self._log_overflows(lines, result.overflows + result.dropped)
        changed: set[str] = set()
        for item in result.sent:
            timestamp = clock.extend(item.timestamp)
            if lines is not None:
                lines.frame(TX, timestamp, item.frame.data, can_id=item.frame.can_id)
            key = self.scheduler.handle_sent(timestamp, item.frame)
            if key is not None:
                self.storage.record_write(key)
                changed.add(WRITES_TODAY)
                if key == RAW and len(item.frame.data) >= FRAME_LENGTH:
                    self._raw_writes[register_of(item.frame.data)] = timestamp
        for item in result.received:
            timestamp = clock.extend(item.timestamp)
            changed |= self.time_programs.handle_frame(item.frame)
            match = self.scheduler.handle_frame(timestamp, item.frame)
            if lines is not None:
                self._log_frame(lines, timestamp, item.frame, match)
            if match is None:
                continue
            value, decoded = match
            if decoded is None:
                _LOGGER.debug(
                    "Implausible value for %s: %s", value.key, item.frame.encode()
                )
                continue
            panel = (
                item.frame.can_id == PANEL_ID
                and frame_kind(item.frame.data) == Kind.WRITE
            )
            self._apply(value.key, decoded, timestamp, changed, panel=panel)
        if self.water is not None:
            self.water.update(lines)
        self._notify(changed)
        if (
            self.channel.available
            and self.master
            and (frames := self.scheduler.next_request(now))
        ):
            self.channel.async_send(frames)
        if self.master and self.scheduler.catching_up:
            self.channel.node.async_exchange_soon(self.channel)
        self._lines = None
        if self._log is not None:
            self._log.async_emit(lines)

    # --------------------------------------------------------- debug log

    def _log_overflows(self, lines: LineBuilder | None, count: int) -> None:
        previous, self._overflows = self._overflows, count
        if lines is not None and previous is not None and count > previous:
            lines.event("overflow", count=count - previous)

    @staticmethod
    def _log_frame(
        lines: LineBuilder,
        timestamp: int,
        frame: CanFrame,
        match: tuple[CanValue, Decoded | None] | None,
    ) -> None:
        if match is None:
            lines.frame(
                RX,
                timestamp,
                frame.data,
                can_id=frame.can_id,
                event={"kind": "unknown"},
            )
            return
        value, decoded = match
        name = entity_name_key(_entity_platform(value.platform), value.key)
        if decoded is None:
            lines.frame(
                RX,
                timestamp,
                frame.data,
                can_id=frame.can_id,
                values=[value_entry(value.key, name, "—")],
                event={"kind": "implausible", "key": value.key},
            )
            return
        text = format_state(decoded.state, value.unit, value.precision)
        lines.frame(
            RX,
            timestamp,
            frame.data,
            can_id=frame.can_id,
            values=[value_entry(value.key, name, text)],
        )

    def _on_lost(self, key: str, write: bool) -> None:
        if (lines := self._lines) is not None:
            lines.event("no_read_back" if write else "no_answer", key=key)

    def _apply(
        self,
        key: str,
        decoded: Decoded,
        timestamp: int,
        changed: set[str],
        *,
        panel: bool = False,
    ) -> None:
        self._updated[key] = timestamp
        if key in self._settings:
            self._track(key, decoded.state, timestamp, panel)
        if self._raw.get(key) != decoded.raw:
            self._raw[key] = decoded.raw
            changed.add(key)
        state = decoded.state
        if key == TV and self._tv_window is not None and isinstance(state, float):
            maximum = self._tv_window.add(state, timestamp, self._tv_publish_ms)
            if maximum is None:
                return
            self._set(TV_MAX, maximum, changed)
        self._set(key, state, changed)
        if self._system_time and key in SYSTEM_TIME_PARTS:
            self._set(
                SYSTEM_TIME,
                system_time(self._states, dt_util.get_default_time_zone()),
                changed,
            )
        if key in SOFTWARE_PARTS:
            self._set(CONTROLLER_SOFTWARE, controller_software(self._states), changed)
            # The parts are attributes of the entity: a new part updates it.
            if key in changed:
                changed.add(CONTROLLER_SOFTWARE)

    # ------------------------------------------------------------ settings

    def _track(self, key: str, state: StateValue, timestamp: int, panel: bool) -> None:
        """Note a value of a setting for the change log and the waiting backups."""
        if panel:
            self._panel_writes[key] = (timestamp, state)
        if self.changes is not None:
            self.changes.observe(key, state, self._source(key, state, timestamp))
        for waiter in list(self._settings_waiters):
            waiter()

    def _source(self, key: str, state: StateValue, timestamp: int) -> ChangeSource:
        """Return who set a setting to a state just received."""
        own = self._write_sources.get(key)
        if own is not None and same_state(own[0], state):
            return own[1]
        heard = self._panel_writes.get(key)
        if (
            heard is not None
            and same_state(heard[1], state)
            and timestamp - heard[0] <= PANEL_WINDOW_MS
        ):
            return PANEL
        address = self.values[key].register.address
        written = self._raw_writes.pop(address, None)
        if written is not None and timestamp - written <= RAW_WINDOW_MS:
            return RAW_SOURCE
        return UNKNOWN

    def missing_settings(self) -> list[str]:
        """Return the settings without a value since the start or reconnect."""
        return [key for key in self.setting_keys if key not in self._updated]

    async def async_read_settings(
        self, timeout: float = SETTINGS_READ_TIMEOUT
    ) -> dict[str, dict[str, Any]]:
        """Wait until every setting has a value; return state and raw value of each.

        Settings that are not polled are asked for once. Raises
        `SettingsReadTimeout` when values are still missing after `timeout`.
        """
        self._check_master()
        if missing := self.missing_settings():
            self.scheduler.read_once(missing)
            self.async_poke()
            future: asyncio.Future[None] = self.hass.loop.create_future()

            @callback
            def _check() -> None:
                if not future.done() and not self.missing_settings():
                    future.set_result(None)

            @callback
            def _timeout(_now: Any) -> None:
                if not future.done():
                    future.set_exception(SettingsReadTimeout(self.missing_settings()))

            self._settings_waiters.append(_check)
            cancel = async_call_later(self.hass, timeout, _timeout)
            try:
                await future
            except SettingsReadTimeout as err:
                _LOGGER.warning(
                    "Settings not read within %s s: %s",
                    timeout,
                    ", ".join(err.missing),
                )
                raise
            finally:
                cancel()
                self._settings_waiters.remove(_check)
                self.scheduler.forget_once(self.missing_settings())
        return {
            key: {"state": self._states.get(key), "raw": self._raw.get(key)}
            for key in self.setting_keys
        }

    def _set(self, key: str, state: CanState, changed: set[str]) -> None:
        previous = self._states.get(key)
        if key in self._states and previous == state:
            return
        self._states[key] = state
        changed.add(key)
        if self._defrost is not None and key == ANTIFREEZE:
            # the switch shows whether the optimization acts
            self._update_defrost_issue()
            changed.add(OPTIMIZED_DEFROSTING)
        if self._defrost is not None and self.master:
            self._defrost_on_change(key, previous, state)

    # ------------------------------------------------- optimized defrosting

    def _defrost_on_change(self, key: str, previous: CanState, state: CanState) -> None:
        defrost = self._defrost
        assert defrost is not None
        operating_state = self._states.get(OPERATING_STATE)
        mode = self._states.get(OPERATING_MODE)
        if key not in (OPERATING_MODE, OPERATING_STATE):
            return
        if not defrost.resumed:
            # the first values after the start: finish an optimization that
            # was running when Home Assistant stopped
            if mode is None or operating_state is None:
                return
            restored = defrost.resume(_text(mode), _text(operating_state))
            if restored is not None:
                _LOGGER.info(
                    "Optimized defrosting: mode summer after the start, back to %s",
                    restored,
                )
                self._write_in_background(OPERATING_MODE, restored, DEFROST_SOURCE)
            return
        if key == OPERATING_MODE:
            defrost.operating_mode_changed(_text(state), _text(operating_state))
        elif key == OPERATING_STATE and self.optimized_defrosting:
            new_mode = defrost.operating_state_changed(
                _text(previous), _text(state), _text(mode)
            )
            if new_mode == SUMMER and not self.defrost_active:
                # with the antifreeze function summer mode does not help
                defrost.saved = STANDBY
                new_mode = None
            if new_mode is not None:
                _LOGGER.info(
                    "Optimized defrosting: operating state %s -> %s, mode %s -> %s",
                    previous,
                    state,
                    mode,
                    new_mode,
                )
                self._write_in_background(OPERATING_MODE, new_mode, DEFROST_SOURCE)

    def _update_defrost_issue(self) -> None:
        """Report the antifreeze temperature that keeps the optimization idle."""
        if self._defrost is None:
            return
        antifreeze = self._states.get(ANTIFREEZE)
        entry_id = self.channel.node.entry.entry_id
        issue_id = f"{ISSUE_DEFROST_ANTIFREEZE}_{entry_id}"
        if self.optimized_defrosting and antifreeze not in (None, ANTIFREEZE_OFF):
            ir.async_create_issue(
                self.hass,
                DOMAIN,
                issue_id,
                is_fixable=True,
                is_persistent=False,
                severity=ir.IssueSeverity.WARNING,
                translation_key=ISSUE_DEFROST_ANTIFREEZE,
                data={"entry_id": entry_id},
            )
        elif antifreeze is not None or not self.optimized_defrosting:
            ir.async_delete_issue(self.hass, DOMAIN, issue_id)

    def async_set_optimized_defrosting(self, on: bool) -> None:
        """Turn the switch of the defrost optimization on or off.

        The antifreeze temperature stays as it is; while it is not off, a
        repair issue offers to set it off.
        """
        self.storage.set_defrost_switch(on)
        self._update_defrost_issue()
        self._notify((OPTIMIZED_DEFROSTING,))

    async def async_set_antifreeze_off(self) -> None:
        """Set the antifreeze temperature off for the defrost optimization."""
        await self.async_write(ANTIFREEZE, ANTIFREEZE_OFF, source=DEFROST_SOURCE)

    # ------------------------------------------------------------- writing

    def _queue_write(self, key: str, state: StateValue, done: Done) -> Job:
        value = self.values[key]
        job = self.scheduler.request_write(key, value.encode(state), done)
        self.channel.async_request_exchange()
        return job

    def _write_in_background(
        self, key: str, state: StateValue, source: ChangeSource
    ) -> None:
        """Write a value for the logic without waiting for the result."""

        async def _write() -> None:
            try:
                await self.async_write(key, state, source=source)
            except HomeAssistantError as err:
                _LOGGER.warning("Writing %s = %s failed: %s", key, state, err)

        self.channel.node.entry.async_create_background_task(
            self.hass, _write(), f"{DOMAIN} write {key}", eager_start=False
        )

    def check_master(self) -> None:
        """Raise unless this instance may write to the heat pump now."""
        self._check_master()

    def _check_master(self) -> None:
        if not self.available:
            raise HomeAssistantError(
                translation_domain=DOMAIN, translation_key="bus_unavailable"
            )
        if not self.master:
            raise HomeAssistantError(
                translation_domain=DOMAIN, translation_key="not_master"
            )

    def _check_writable(self, key: str) -> None:
        self._check_master()
        if not self.scheduler.knows(key):  # pragma: no cover
            raise HomeAssistantError(
                translation_domain=DOMAIN,
                translation_key="value_not_polled",
                translation_placeholders={"key": key},
            )

    async def async_write(
        self,
        key: str,
        state: StateValue,
        *,
        force: bool = False,
        source: ChangeSource = UNKNOWN,
    ) -> None:
        """Write a setting and wait until the heat pump reports the new value.

        Nothing is written if the setting already has the value (after
        rounding to what the setting can store), unless `force` is set.
        `source` names the writer in the change log.
        """
        value = self.values[key]
        try:
            wanted = value.normalize(state)
            value.encode(wanted)
        except (TypeError, ValueError) as err:
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="invalid_value",
                translation_placeholders={"key": key, "value": str(state)},
            ) from err
        self._check_writable(key)
        if not force and _same(self._states.get(key), wanted):
            return
        future: asyncio.Future[Outcome] = self.hass.loop.create_future()

        def _done(outcome: Outcome) -> None:
            if not future.done():
                future.set_result(outcome)

        job = self._queue_write(key, wanted, _done)
        self._write_sources[key] = (wanted, source)
        try:
            async with asyncio.timeout(WRITE_TIMEOUT):
                outcome = await future
        except TimeoutError:
            job.cancel()
            raise HomeAssistantError(
                translation_domain=DOMAIN,
                translation_key="write_not_confirmed",
                translation_placeholders={"key": key},
            ) from None
        finally:
            if self._write_sources.get(key, (None, None))[1] is source:
                del self._write_sources[key]
        if not outcome.sent:
            raise HomeAssistantError(
                translation_domain=DOMAIN,
                translation_key="write_not_sent",
                translation_placeholders={"key": key},
            )
        if outcome.answer is None:
            raise HomeAssistantError(
                translation_domain=DOMAIN,
                translation_key="write_not_confirmed",
                translation_placeholders={"key": key},
            )
        actual = outcome.decoded.state if outcome.decoded is not None else None
        if not _same(actual, wanted):
            raise HomeAssistantError(
                translation_domain=DOMAIN,
                translation_key="write_rejected",
                translation_placeholders={
                    "key": key,
                    "value": str(wanted),
                    "actual": str(actual),
                },
            )

    async def async_run_hot_water(self) -> None:
        """Start a hot water load: hot water setpoint 1 to 70 °C and back."""
        self._check_writable(HOT_WATER_SETPOINT)
        current = self._states.get(HOT_WATER_SETPOINT)
        if not isinstance(current, float):
            raise HomeAssistantError(
                translation_domain=DOMAIN,
                translation_key="value_unknown",
                translation_placeholders={"key": HOT_WATER_SETPOINT},
            )
        _LOGGER.info(
            "Hot water run: setpoint %s -> %s °C", current, DHW_RUN_TEMPERATURE
        )
        try:
            await self.async_write(
                HOT_WATER_SETPOINT, DHW_RUN_TEMPERATURE, source=HOT_WATER_SOURCE
            )
        except HomeAssistantError:
            # The setpoint may have been taken even without read-back.
            await self._async_restore(current, force=True)
            raise
        await self._async_restore(current, force=False)

    async def _async_restore(self, setpoint: float, *, force: bool) -> None:
        try:
            await self.async_write(
                HOT_WATER_SETPOINT, setpoint, force=force, source=HOT_WATER_SOURCE
            )
        except HomeAssistantError as err:
            _LOGGER.error(
                "Hot water run: setting the setpoint back to %s °C failed: %s",
                setpoint,
                err,
            )
            if not force:
                raise

    async def async_send_raw(self, data: bytes, key: str = RAW) -> CanFrame | None:
        """Send a raw frame; return the answer to a read request, if any.

        `key` names a written frame in the count of the writes.
        """
        self._check_master()
        future: asyncio.Future[Outcome] = self.hass.loop.create_future()

        def _done(outcome: Outcome) -> None:
            if not future.done():
                future.set_result(outcome)

        job = self.scheduler.request_raw(data, _done, key)
        self.channel.async_request_exchange()
        try:
            async with asyncio.timeout(WRITE_TIMEOUT):
                outcome = await future
        except TimeoutError:
            job.cancel()
            raise HomeAssistantError(
                translation_domain=DOMAIN, translation_key="raw_not_sent"
            ) from None
        if not outcome.sent:
            raise HomeAssistantError(
                translation_domain=DOMAIN, translation_key="raw_not_sent"
            )
        return outcome.answer

    # ---------------------------------------------------------- diagnostics

    def diagnostics(self) -> dict[str, Any]:
        """Return the values, the logic and the scheduler state."""

        def _plain(state: CanState) -> Any:
            return state.isoformat() if isinstance(state, datetime) else state

        return {
            "available": self.available,
            "master": self.master,
            "values": {
                key: {
                    "state": _plain(state),
                    "raw": f"{self._raw[key]:04X}" if key in self._raw else None,
                    "updated": self._updated.get(key),
                }
                for key, state in sorted(self._states.items())
            },
            "defrost_saved_mode": self.defrost_saved_mode,
            "storage": self.storage.diagnostics(),
            "scheduler": self.scheduler.diagnostics(),
        }


def _text(state: CanState) -> str | None:
    return state if isinstance(state, str) else None
