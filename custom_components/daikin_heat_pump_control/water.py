"""Values of the water side: one package for both buses.

Everything derived from the flow (Tv), backup heater flow (TvBH) and return
(Tr) temperatures exists once: spread, thermal power, COP and EER, the
differences, the highest flow temperature and the system diagnosis; also the
count of the defrosts. Tv, Tr and TvBH come from
the bus chosen in the options (CAN or UART), the other inputs from CAN (from
UART on installations without CAN). A chosen bus without a value gives
unknown values; there is no fallback to the other bus. The electric power of
the COP and the EER comes from the entity chosen in the options, else from
the estimate of the outdoor unit (UART).

With both buses the options also tell whether the other bus is shown in
addition (its entities and the second row of the dashboard); the source is
always shown, so the values are computed from what is visible.
"""

from collections import defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime
import logging
from typing import TYPE_CHECKING, Any, Final

from homeassistant.const import ATTR_UNIT_OF_MEASUREMENT, UnitOfPower
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers.event import (
    async_track_point_in_utc_time,
    async_track_state_change_event,
    async_track_time_change,
)
from homeassistant.util import dt as dt_util
from homeassistant.util.unit_conversion import PowerConverter

from .const import (
    CONF_FLOW_SHOW_OTHER,
    CONF_FLOW_SOURCE,
    CONF_RETURN_SHOW_OTHER,
    CONF_RETURN_SOURCE,
    CONF_TVBH_SHOW_OTHER,
    CONF_TVBH_SOURCE,
    Bus,
)
from .indoor import WaterSensors, indoor_water_sensors
from .logic import cop, defrost_stats
from .logic.derived import DERIVED, SMOOTHED, Derived, thermal_power
from .logic.errors import OK, ErrorDetection, ErrorSettings, known
from .logic.smoothing import Smoother

if TYPE_CHECKING:
    from .coordinator import CanCoordinator
    from .debug import LineBuilder
    from .runtime import DaikinConfigEntry
    from .storage import CopStorage, DefrostStorage
    from .uart_coordinator import UartCoordinator

_LOGGER = logging.getLogger(__name__)

TV: Final = "tv"
TR: Final = "tr"
TVBH: Final = "tvbh"
TV_MAX: Final = "tv_max"
SYSTEM_DIAGNOSIS: Final = "system_diagnosis"
TEMPERATURE_SPREAD: Final = "temperature_spread"

# Inputs of the package: key -> (CAN key, UART key). Tv and Tr come from the
# bus chosen for them, the others from CAN when there is CAN.
INPUTS: Final[dict[str, tuple[str | None, str | None]]] = {
    TV: ("tv", "tv"),
    TR: ("tr", "tr"),
    TVBH: ("tvbh", "tv_bh"),
    "flow_rate": ("flow_rate", "flow_rate"),
    "target_supply_temperature": ("target_supply_temperature", "supply_setpoint"),
    "tdhw1": ("tdhw1", "dhw_temp"),
    "mode_of_operating": ("mode_of_operating", "mode_of_operating"),
    "status_kompressor": ("status_kompressor", "inv_freq"),
    # positions are commands of the controller: CAN only
    "dhw_mixer_position": ("dhw_mixer_position", None),
    "bypass_valve": ("bypass_valve", None),
    # the mode of operating of CAN tells a defrost; UART has its own flag
    "defrost": (None, "defrost_operation"),
    "outdoor": ("temperature_outside", "outdoor_temp"),
}
# Inputs a value uses where the bus has them.
OPTIONAL_INPUTS: Final = frozenset({"defrost", "outdoor"})
COP_INPUTS: Final = (
    TV,
    TR,
    "flow_rate",
    "status_kompressor",
    "mode_of_operating",
    "defrost",
)
# Count and duration (min) of the defrosts per period, and the last defrost.
DEFROST_COUNTS: Final[dict[str, str]] = {
    defrost_stats.TOTAL: "defrost_count",
    defrost_stats.TODAY: "defrost_count_today",
    defrost_stats.MONTH: "defrost_count_month",
    defrost_stats.DAYS_30: "defrost_count_30_days",
    defrost_stats.SEASON: "defrost_count_season",
}
DEFROST_TIMES: Final[dict[str, str]] = {
    defrost_stats.TOTAL: "defrost_time",
    defrost_stats.TODAY: "defrost_time_today",
    defrost_stats.MONTH: "defrost_time_month",
    defrost_stats.DAYS_30: "defrost_time_30_days",
    defrost_stats.SEASON: "defrost_time_season",
}
LAST_DEFROST: Final = "last_defrost"
DEFROST_KEYS: Final = (*DEFROST_COUNTS.values(), *DEFROST_TIMES.values(), LAST_DEFROST)
DEFROST_INPUTS: Final = ("mode_of_operating", "defrost", TR, "outdoor")
# Listener key of any change of the defrost log.
DEFROSTS: Final = "defrosts"
DEFROSTING: Final = "defrosting"
SUMMER: Final = "summer"

# Table key of the electric power of the outdoor unit (UART): measured current, assumed voltage.
INVERTER_POWER: Final = "inverter_power"

# Values of the package, the inputs they need and whether they use Tv / Tr.
DERIVED_KEYS: Final = tuple(derived.key for derived in DERIVED)
SMOOTHED_KEYS: Final = tuple(SMOOTHED)
KEYS: Final[tuple[str, ...]] = (
    *DERIVED_KEYS,
    *SMOOTHED_KEYS,
    *cop.KEYS,
    *DEFROST_KEYS,
    TV_MAX,
    SYSTEM_DIAGNOSIS,
)


def needs(key: str) -> tuple[str, ...]:
    """Return the inputs of a value of the package."""
    if key in cop.KEYS:
        return COP_INPUTS
    if key in DEFROST_KEYS:
        return DEFROST_INPUTS
    if key == TV_MAX:
        return (TV,)
    if key == SYSTEM_DIAGNOSIS:
        return tuple(INPUTS)
    if key in SMOOTHED:
        return SMOOTHED[key].inputs
    return next(derived.inputs for derived in DERIVED if derived.key == key)


def offered(
    key: str, can: bool, uart_keys: Iterable[str], electric: bool = False
) -> bool:
    """Return True when the buses give every input of a value.

    COP and EER need an electric power (`electric`). With CAN every other
    value is offered; without it the system diagnosis is not (the valve
    positions exist on CAN only) and the others need their UART inputs.
    """
    if key in cop.KEYS and not electric:
        return False
    if can:
        return True
    if key in DEFROST_KEYS:
        # without CAN only the flag of the outdoor unit tells a defrost
        return INPUTS["defrost"][1] in set(uart_keys)
    if key == SYSTEM_DIAGNOSIS:
        return False
    keys = set(uart_keys)
    return all(
        INPUTS[name][1] in keys for name in needs(key) if name not in OPTIONAL_INPUTS
    )


def defaults(
    can: bool, uart_keys: Iterable[str], electric: bool = False
) -> dict[str, bool]:
    """Return the values of the package and whether they are enabled by default."""
    uart_keys = list(uart_keys)
    return {key: True for key in KEYS if offered(key, can, uart_keys, electric)}


@dataclass(frozen=True, slots=True)
class Sources:
    """Bus of the flow, the return and the backup heater flow temperature."""

    flow: Bus = Bus.CAN
    ret: Bus = Bus.CAN
    tvbh: Bus = Bus.CAN

    def of(self, name: str) -> Bus | None:
        """Return the bus of an input with its own source, None for the others."""
        return {TV: self.flow, TR: self.ret, TVBH: self.tvbh}.get(name)


# Measurements with a source and an optional second bus: name -> (source
# option, show option, source attribute).
SOURCED: Final[dict[str, tuple[str, str, str]]] = {
    TV: (CONF_FLOW_SOURCE, CONF_FLOW_SHOW_OTHER, "flow_source"),
    TR: (CONF_RETURN_SOURCE, CONF_RETURN_SHOW_OTHER, "return_source"),
    TVBH: (CONF_TVBH_SOURCE, CONF_TVBH_SHOW_OTHER, "tvbh_source"),
}


@dataclass(frozen=True, slots=True)
class WaterDisplay:
    """Sources of Tv, Tr and TvBH and whether the dashboard shows the other bus too."""

    sources: Sources
    show_other: Mapping[str, bool]
    # Both buses read the same sensors (the CAN entities are disabled by default).
    shared: bool = False

    def entity_key(self, name: str, bus: Bus) -> str:
        """Return the key of the entity of a measurement on a bus."""
        can_key, uart_key = INPUTS[name]
        key = can_key if bus is Bus.CAN else uart_key
        assert key is not None
        return key

    def shown(self, name: str, bus: Bus) -> bool:
        """Return True when the dashboard shows a measurement on a bus."""
        return self.sources.of(name) is bus or self.show_other.get(name, True)

    def settings(self) -> dict[str, list[Any]]:
        """Return source and whether the other bus is shown, per measurement."""
        return {
            name: [str(self.sources.of(name)), self.show_other.get(name, True)]
            for name in SOURCED
        }

    def disabled_by_default(self) -> dict[Bus, set[str]]:
        """Return the entity keys of each bus that are disabled by default.

        Only with shared sensors: the CAN readings that are not the source.
        """
        disabled: dict[Bus, set[str]] = {Bus.CAN: set(), Bus.UART: set()}
        if self.shared:
            for name in SOURCED:
                if self.sources.of(name) is not Bus.CAN:
                    disabled[Bus.CAN].add(self.entity_key(name, Bus.CAN))
        return disabled


def water_display(
    options: Mapping[str, Any], indoor_model: object, *, can: bool, uart: bool
) -> WaterDisplay:
    """Return the sources and the shown buses of Tv, Tr and TvBH.

    With both buses the options decide, else the defaults of the indoor unit:
    own sensors on both buses: CAN, the other bus shown; the same sensors:
    UART, CAN not shown. With one bus it is the source.
    """
    if not (can and uart):
        bus = Bus.CAN if can else Bus.UART
        return WaterDisplay(Sources(bus, bus, bus), dict.fromkeys(SOURCED, False))
    shared = indoor_water_sensors(indoor_model) is WaterSensors.SHARED
    default_source = Bus.UART if shared else Bus.CAN
    buses: dict[str, Bus] = {}
    show: dict[str, bool] = {}
    for name, (source_key, show_key, _attribute) in SOURCED.items():
        value = options.get(source_key)
        buses[name] = source_option(value) if value is not None else default_source
        shown = options.get(show_key)
        show[name] = shown if isinstance(shown, bool) else not shared
    return WaterDisplay(Sources(buses[TV], buses[TR], buses[TVBH]), show, shared)


def needed_inputs(
    active: Iterable[str], sources: Sources, bus: Bus, main: Bus
) -> set[str]:
    """Return the table keys of `bus` the active values of the package need.

    Tv and Tr come from their sources, the other inputs from `main` (CAN
    when there is CAN).
    """
    needed: set[str] = set()
    for key in active:
        for name in needs(key):
            source = sources.of(name) or main
            if source is not bus:
                continue
            can_key, uart_key = INPUTS[name]
            table_key = can_key if bus is Bus.CAN else uart_key
            if table_key is not None:
                needed.add(table_key)
    return needed


@dataclass(frozen=True, slots=True)
class Electric:
    """Source of the electric power of COP and EER.

    An entity chosen in the options, else (`entity_id` None) the estimate of
    the outdoor unit on UART.
    """

    entity_id: str | None = None


def electric_source(
    external: object, uart_keys: Iterable[str] | None
) -> Electric | None:
    """Return the source of the electric power, None without one."""
    if isinstance(external, str) and external:
        return Electric(external)
    if uart_keys is not None and INVERTER_POWER in uart_keys:
        return Electric()
    return None


def electric_needs(active: Iterable[str], electric: Electric | None) -> set[str]:
    """Return the UART keys COP and EER need for the electric power."""
    if electric is None or electric.entity_id is not None:
        return set()
    return {INVERTER_POWER} if set(active) & set(cop.KEYS) else set()


def _kilowatts(value: object, unit: object) -> float | None:
    """Return a power in kW, None without a number or a power unit."""
    try:
        number = float(str(value))
    except ValueError:
        return None
    if unit not in PowerConverter.VALID_UNITS:
        return None
    return PowerConverter.convert(number, str(unit), UnitOfPower.KILO_WATT)


class WaterSide:
    """Compute the values of the water side from the states of the buses."""

    def __init__(
        self,
        entry: DaikinConfigEntry,
        *,
        offered: Mapping[str, bool],
        can: CanCoordinator | None,
        uart: UartCoordinator | None,
        sources: Sources,
        active: Iterable[str],
        settings: ErrorSettings | None = None,
        hass: HomeAssistant | None = None,
        electric: Electric | None = None,
        defrost_storage: DefrostStorage | None = None,
        cop_storage: CopStorage | None = None,
    ) -> None:
        """Initialize for the active values of the package.

        `offered` holds the values the buses can give and whether they are
        enabled by default; `electric` is the source of the electric power of
        COP and EER; `defrost_storage` keeps the log of the defrosts,
        `cop_storage` the wait of COP and EER over a restart.
        """
        self.entry = entry
        self.hass = hass
        self.offered = dict(offered)
        self.can = can
        self.uart = uart
        self.sources = sources
        self.electric = electric
        self.bus = Bus.CAN if can is not None else Bus.UART
        self.active = set(active)
        self._cop_active = bool(self.active & set(cop.KEYS))
        self._cop_storage = cop_storage
        self._hold = cop.CopHold(cop_storage.data if cop_storage else None)
        self._hold_key = self._hold.key()
        if cop_storage is not None:
            cop_storage.follow(self._hold.stored)
        self._cop_attributes: dict[str, dict[str, str]] = {}
        self._cop_timer: CALLBACK_TYPE | None = None
        self._cop_timer_at: datetime | None = None
        self._defrost_storage = defrost_storage
        self._defrosts = (
            defrost_stats.DefrostLog(defrost_storage.data)
            if defrost_storage is not None and self.active & set(DEFROST_KEYS)
            else None
        )
        self._defrost_day: str | None = None
        self._defrost_attributes: dict[str, Any] = {}
        self._derived: list[Derived] = [
            derived
            for derived in DERIVED
            if derived.key in self.active or derived.smoothed in self.active
        ]
        self._smoothers: dict[str, Smoother] = {
            key: Smoother()
            for key in (*SMOOTHED, *cop.SMOOTHED_KEYS)
            if key in self.active
        }
        self._errors = (
            ErrorDetection(settings or ErrorSettings())
            if SYSTEM_DIAGNOSIS in self.active and can is not None
            else None
        )
        self._diagnosis_due: int | None = None
        self._inputs: dict[str, object] = {}
        self._states: dict[str, Any] = {}
        self._listeners: dict[str, list[CALLBACK_TYPE]] = defaultdict(list)

    # ------------------------------------------------------------ access

    @property
    def available(self) -> bool:
        """Return True while the bus of the package can be used."""
        coordinator = self.can if self.bus is Bus.CAN else self.uart
        return coordinator is not None and coordinator.available

    def state(self, key: str) -> Any:
        """Return the current state of a value."""
        return self._states.get(key)

    def attributes(self, key: str) -> dict[str, str]:
        """Return the buses a value takes Tv, Tr and TvBH from.

        COP and EER add why they are unknown and when they come again.
        """
        if key in DEFROST_KEYS:
            return dict(self._defrost_attributes) if key == LAST_DEFROST else {}
        inputs = needs(key)
        return {
            **{
                attribute: bus.value
                for name, (_source, _show, attribute) in SOURCED.items()
                if name in inputs and (bus := self.sources.of(name)) is not None
            },
            **self._cop_attributes.get(key, {}),
        }

    @property
    def defrosts(self) -> defrost_stats.DefrostLog | None:
        """Return the log of the defrosts, None while no value of it is enabled."""
        return self._defrosts

    async def async_save_cop(self) -> None:
        """Store the wait of COP and EER now (before an unload)."""
        if self._cop_storage is not None:
            await self._cop_storage.async_save()

    @callback
    def async_start(self) -> CALLBACK_TYPE:
        """Follow the entity of the electric power; return the stop function."""
        hass = self.hass
        electric = self.electric
        stops: list[CALLBACK_TYPE] = []
        if (
            hass is not None
            and self._cop_active
            and electric is not None
            and electric.entity_id is not None
        ):

            @callback
            def _changed(_event: Event[Any]) -> None:
                self.update()

            stops.append(
                async_track_state_change_event(hass, electric.entity_id, _changed)
            )

        if hass is not None and self._defrosts is not None:

            @callback
            def _new_day(_now: datetime) -> None:
                self.update()

            # the periods move on at midnight
            stops.append(
                async_track_time_change(hass, _new_day, hour=0, minute=0, second=1)
            )

        @callback
        def _stop() -> None:
            for stop in stops:
                stop()
            self._cancel_cop_timer()

        return _stop

    @callback
    def async_add_listener(self, key: str, listener: CALLBACK_TYPE) -> CALLBACK_TYPE:
        """Register a listener for changes of a value."""
        self._listeners[key].append(listener)

        @callback
        def _remove() -> None:
            self._listeners[key].remove(listener)

        return _remove

    # ------------------------------------------------------------ inputs

    def _coordinator_state(self, bus: Bus, key: str | None) -> object:
        if key is None:
            return None
        coordinator = self.can if bus is Bus.CAN else self.uart
        if coordinator is None or not coordinator.available:
            return None
        return coordinator.state(key)

    def _read_inputs(self) -> dict[str, object]:
        values: dict[str, object] = {}
        for name, (can_key, uart_key) in INPUTS.items():
            bus = self.sources.of(name) or self.bus
            value = self._coordinator_state(
                bus, can_key if bus is Bus.CAN else uart_key
            )
            if name == "status_kompressor" and bus is Bus.UART:
                # the compressor runs while its speed is above 0
                value = (
                    None
                    if not isinstance(value, int | float) or isinstance(value, bool)
                    else value > 0
                )
            values[name] = value
        return values

    def _tv_max(self) -> object:
        return self._coordinator_state(self.sources.flow, TV_MAX)

    def _electric_power(self) -> float | None:
        """Return the electric power in kW, None while unknown."""
        electric = self.electric
        if electric is None:
            return None
        if electric.entity_id is None:
            value = self._coordinator_state(Bus.UART, INVERTER_POWER)
            if isinstance(value, bool) or not isinstance(value, float | int):
                return None
            return float(value)
        if (
            self.hass is None
            or (state := self.hass.states.get(electric.entity_id)) is None
        ):
            return None
        return _kilowatts(state.state, state.attributes.get(ATTR_UNIT_OF_MEASUREMENT))

    # ------------------------------------------------------------ update

    @callback
    def update(self, lines: LineBuilder | None = None) -> None:
        """Compute again after the states of a bus changed; notify the listeners."""
        changed: set[str] = set()
        inputs = self._read_inputs()
        changed_inputs = {
            name for name, value in inputs.items() if self._inputs.get(name) != value
        }
        self._inputs = inputs
        if changed_inputs:
            for derived in self._derived:
                value = derived.compute(inputs)
                self._set(derived.key, value, changed)
                if derived.smoothed in self._smoothers:
                    self._smoothers[derived.smoothed].set_raw(value)
        if self._errors is not None:
            for name in changed_inputs:
                self._errors.changed(name)
        now_ms = int(dt_util.utcnow().timestamp() * 1000)
        for key, smoother in self._smoothers.items():
            if key not in cop.SMOOTHED_KEYS:
                self._smooth(key, smoother, now_ms, changed)
        if self._cop_active:
            self._update_cop(inputs, changed)
        if self._defrosts is not None:
            self._update_defrosts(inputs, changed)
        for key, smoother in self._smoothers.items():
            if key in cop.SMOOTHED_KEYS:
                self._smooth(key, smoother, now_ms, changed)
        if TV_MAX in self.active:
            self._set(TV_MAX, self._tv_max(), changed)
        self._diagnose(now_ms, changed_inputs | changed, changed)
        if lines is not None and changed:
            lines.computed(self._states, changed, bus=self.bus)
        for key in changed:
            for listener in list(self._listeners.get(key, ())):
                listener()

    def _smooth(
        self, key: str, smoother: Smoother, now_ms: int, changed: set[str]
    ) -> None:
        if smoother.raw is None:
            if smoother.value is not None:
                smoother.reset()
                self._set(key, None, changed)
        elif smoother.update(now_ms / 1000):
            self._set(key, smoother.value, changed)

    def _update_cop(self, inputs: Mapping[str, object], changed: set[str]) -> None:
        """Compute COP and EER: known only while the compressor runs steadily."""
        now = dt_util.utcnow()
        phase = self._hold.update(
            running=inputs.get("status_kompressor"),
            mode=inputs.get("mode_of_operating"),
            defrost=inputs.get("defrost"),
            now=now,
        )
        if self._cop_storage is not None and self._hold.key() != self._hold_key:
            self._hold_key = self._hold.key()
            self._cop_storage.changed()
        values: dict[str, float | None] = dict.fromkeys(cop.RAW_KEYS)
        reasons: dict[str, cop.Reason | None] = dict.fromkeys(
            cop.RAW_KEYS, phase.reason
        )
        if phase.kind is not None:
            own = cop.COP_RAW if phase.kind is cop.Kind.HEATING else cop.EER_RAW
            other = cop.EER_RAW if own == cop.COP_RAW else cop.COP_RAW
            reasons[other] = cop.Reason.MODE
            numbers = [inputs.get(name) for name in (TV, TR, "flow_rate")]
            electric = self._electric_power()
            value = None
            if electric is not None and all(
                isinstance(number, float | int) and not isinstance(number, bool)
                for number in numbers
            ):
                tv, tr, flow = (float(number) for number in numbers)  # type: ignore[arg-type]
                value = cop.ratio(thermal_power(tv, tr, flow), electric, phase.kind)
            values[own] = value
            reasons[own] = cop.Reason.NO_POWER if value is None else None
        for raw_key in cop.RAW_KEYS:
            if raw_key in self.active:
                self._set(raw_key, values[raw_key], changed)
        for smoothed, raw_key in cop.SMOOTHED_KEYS.items():
            if (smoother := self._smoothers.get(smoothed)) is not None:
                smoother.set_raw(values[raw_key])
            attributes: dict[str, str] = {}
            if (reason := reasons[raw_key]) is not None:
                attributes["reason"] = reason.value
                if phase.valid_at is not None and reason is phase.reason:
                    attributes["valid_at"] = phase.valid_at.isoformat()
            for key in (raw_key, smoothed):
                if key in self.active and self._cop_attributes.get(key) != attributes:
                    self._cop_attributes[key] = attributes
                    changed.add(key)
        self._schedule_cop(phase.valid_at)

    def _update_defrosts(self, inputs: Mapping[str, object], changed: set[str]) -> None:
        """Count the defrosts and set the values of the periods."""
        log = self._defrosts
        assert log is not None
        mode = inputs.get("mode_of_operating")
        flag = inputs.get("defrost")
        defrosting = (
            True
            if mode == DEFROSTING or flag is True
            else None
            if mode is None and flag is None
            else False
        )
        now = dt_util.now()
        outdoor = inputs.get("outdoor")
        tr = inputs.get(TR)
        mode_set = self.can.state("operating_mode") if self.can is not None else None
        conditions = defrost_stats.Conditions(
            outdoor=float(outdoor) if isinstance(outdoor, float | int) else None,
            return_temperature=float(tr) if isinstance(tr, float | int) else None,
            optimized=None if mode_set is None else mode_set == SUMMER,
        )
        logged = log.update(defrosting, now, conditions)
        if logged and self._defrost_storage is not None:
            self._defrost_storage.save(log.data())
        if logged or now.date().isoformat() != self._defrost_day:
            self._publish_defrosts(now, changed)

    @callback
    def defrosts_changed(self) -> None:
        """Store the log and show it again after it was changed from outside."""
        log = self._defrosts
        if log is None:
            return
        if self._defrost_storage is not None:
            self._defrost_storage.save(log.data())
        changed: set[str] = set()
        self._publish_defrosts(dt_util.now(), changed)
        for key in changed:
            for listener in list(self._listeners.get(key, ())):
                listener()

    def _publish_defrosts(self, now: datetime, changed: set[str]) -> None:
        """Set the values of the periods and of the last defrost."""
        log = self._defrosts
        assert log is not None
        self._defrost_day = now.date().isoformat()
        today = now.date()
        for period, key in DEFROST_COUNTS.items():
            if key in self.active:
                self._set(key, log.totals(period, today).count, changed)
        for period, key in DEFROST_TIMES.items():
            if key in self.active:
                seconds = log.totals(period, today).seconds
                self._set(key, round(seconds / 60, 1), changed)
        last = log.last
        if LAST_DEFROST in self.active and last is not None:
            self._set(LAST_DEFROST, datetime.fromisoformat(last["start"]), changed)
            duration = last.get("seconds")
            attributes = {
                "duration_min": None if duration is None else round(duration / 60, 1),
                "outdoor_temperature": last.get("outdoor"),
                "return_temperature": last.get("return_temperature"),
                "optimized": last.get("optimized"),
            }
            if attributes != self._defrost_attributes:
                self._defrost_attributes = attributes
                changed.add(LAST_DEFROST)
        changed.add(DEFROSTS)

    def _schedule_cop(self, at: datetime | None) -> None:
        """Compute again when the waiting time ends."""
        if at == self._cop_timer_at:
            return
        self._cancel_cop_timer()
        if at is None or self.hass is None:
            return

        @callback
        def _due(_now: datetime) -> None:
            self._cop_timer = None
            self._cop_timer_at = None
            self.update()

        self._cop_timer_at = at
        self._cop_timer = async_track_point_in_utc_time(self.hass, _due, at)

    def _cancel_cop_timer(self) -> None:
        if self._cop_timer is not None:
            self._cop_timer()
        self._cop_timer = None
        self._cop_timer_at = None

    def _set(self, key: str, value: object, changed: set[str]) -> None:
        if key in self._states and self._states[key] == value:
            return
        self._states[key] = value
        changed.add(key)

    def _diagnose(self, now: int, changed_keys: set[str], changed: set[str]) -> None:
        """Run the checks when an input changed or a holding time ran out."""
        errors = self._errors
        if errors is None:
            return
        due = self._diagnosis_due
        if not changed_keys and (due is None or now <= due):
            return
        values: dict[str, object] = {
            **self._inputs,
            TEMPERATURE_SPREAD: self._states.get(TEMPERATURE_SPREAD),
        }
        state: str | None = None
        if known(values):
            finding = errors.evaluate(values, now)
            state = OK if finding is None else str(finding)
        self._diagnosis_due = errors.next_due(now)
        previous = self._states.get(SYSTEM_DIAGNOSIS)
        if state == previous:
            return
        if state not in (None, OK):
            _LOGGER.warning("System diagnosis found a fault: %s", state)
        elif previous not in (None, OK):
            _LOGGER.info("System diagnosis no longer finds %s", previous)
        self._set(SYSTEM_DIAGNOSIS, state, changed)

    def diagnostics(self) -> dict[str, Any]:
        """Return the sources, inputs and values for the diagnostics."""
        return {
            "flow_source": self.sources.flow.value,
            "return_source": self.sources.ret.value,
            "tvbh_source": self.sources.tvbh.value,
            "inputs": dict(self._inputs),
            "values": dict(sorted(self._states.items())),
        }


def source_option(value: object) -> Bus:
    """Return the bus of a source option (CAN unless UART is chosen)."""
    return Bus.UART if value == Bus.UART.value else Bus.CAN
