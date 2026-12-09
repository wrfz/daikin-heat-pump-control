"""Values of the water side: one package for both buses.

Everything derived from the flow (Tv), backup heater flow (TvBH) and return
(Tr) temperatures exists once: spread, thermal power, the differences, the
highest flow temperature and the system diagnosis. Tv, Tr and TvBH come from
the bus chosen in the options (CAN or UART), the other inputs from CAN (from
UART on installations without CAN). A chosen bus without a value gives
unknown values; there is no fallback to the other bus.

With both buses the options also tell whether the other bus is shown in
addition (its entities and the second row of the dashboard); the source is
always shown, so the values are computed from what is visible.
"""

from collections import defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
import logging
from typing import TYPE_CHECKING, Any, Final

from homeassistant.core import CALLBACK_TYPE, callback
from homeassistant.util import dt as dt_util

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
from .logic.derived import DERIVED, SMOOTHED, Derived
from .logic.errors import OK, ErrorDetection, ErrorSettings, known
from .logic.smoothing import Smoother

if TYPE_CHECKING:
    from .coordinator import CanCoordinator
    from .debug import LineBuilder
    from .runtime import DaikinConfigEntry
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
}

# Values of the package, the inputs they need and whether they use Tv / Tr.
DERIVED_KEYS: Final = tuple(derived.key for derived in DERIVED)
SMOOTHED_KEYS: Final = tuple(SMOOTHED)
KEYS: Final[tuple[str, ...]] = (
    *DERIVED_KEYS,
    *SMOOTHED_KEYS,
    TV_MAX,
    SYSTEM_DIAGNOSIS,
)
DISABLED_BY_DEFAULT: Final = frozenset({"thermal_power_raw", "temperature_spread_raw"})


def needs(key: str) -> tuple[str, ...]:
    """Return the inputs of a value of the package."""
    if key == TV_MAX:
        return (TV,)
    if key == SYSTEM_DIAGNOSIS:
        return tuple(INPUTS)
    if key in SMOOTHED:
        return SMOOTHED[key].inputs
    return next(derived.inputs for derived in DERIVED if derived.key == key)


def offered(key: str, can: bool, uart_keys: Iterable[str]) -> bool:
    """Return True when the buses give every input of a value.

    With CAN every value is offered; without it the system diagnosis is not
    (the valve positions exist on CAN only) and the others need their UART
    inputs.
    """
    if can:
        return True
    if key == SYSTEM_DIAGNOSIS:
        return False
    keys = set(uart_keys)
    return all(INPUTS[name][1] in keys for name in needs(key))


def defaults(can: bool, uart_keys: Iterable[str]) -> dict[str, bool]:
    """Return the values of the package and whether they are enabled by default."""
    uart_keys = list(uart_keys)
    return {
        key: key not in DISABLED_BY_DEFAULT
        for key in KEYS
        if offered(key, can, uart_keys)
    }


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
    ) -> None:
        """Initialize for the active values of the package.

        `offered` holds the values the buses can give and whether they are
        enabled by default.
        """
        self.entry = entry
        self.offered = dict(offered)
        self.can = can
        self.uart = uart
        self.sources = sources
        self.bus = Bus.CAN if can is not None else Bus.UART
        self.active = set(active)
        self._derived: list[Derived] = [
            derived
            for derived in DERIVED
            if derived.key in self.active or derived.smoothed in self.active
        ]
        self._smoothers: dict[str, Smoother] = {
            key: Smoother() for key in SMOOTHED if key in self.active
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
        """Return the buses a value takes Tv, Tr and TvBH from."""
        inputs = needs(key)
        return {
            attribute: bus.value
            for name, (_source, _show, attribute) in SOURCED.items()
            if name in inputs and (bus := self.sources.of(name)) is not None
        }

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
            if smoother.raw is None:
                if smoother.value is not None:
                    smoother.reset()
                    self._set(key, None, changed)
            elif smoother.update(now_ms / 1000):
                self._set(key, smoother.value, changed)
        if TV_MAX in self.active:
            self._set(TV_MAX, self._tv_max(), changed)
        self._diagnose(now_ms, changed_inputs | changed, changed)
        if lines is not None and changed:
            lines.computed(self._states, changed, bus=self.bus)
        for key in changed:
            for listener in list(self._listeners.get(key, ())):
                listener()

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
