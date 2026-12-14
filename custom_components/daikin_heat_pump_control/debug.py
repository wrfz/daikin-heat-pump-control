"""Bus log of the debug panel.

The coordinators write lines only while a debug panel listens to their bus;
otherwise no line is built. The log lives in `hass.data` and outlasts a reload
of the config entry, so an open panel keeps reading.
"""

from collections.abc import Callable, Collection, Iterable, Mapping
import time
from typing import Any, Final

from homeassistant.const import __version__ as HA_VERSION
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.util.hass_dict import HassKey

from .const import DOMAIN, Bus

DATA_BUS_LOG: Final[HassKey[BusLog]] = HassKey(f"{DOMAIN}_bus_log")

RX: Final = "rx"
TX: Final = "tx"
EVENT: Final = "event"
# Values the integration computed from the bus values.
CALC: Final = "calc"
# State of the integration itself: switches, master, connections, options,
# values of other entities (debug_state.py). Such a line has no ESP time.
STATE: Final = "state"
# Lines of the integration rather than of the bus traffic (filter "computed").
OWN_LINES: Final = frozenset({CALC, STATE})

# Unit and decimals of the computed values in the log, as their entities.
COMPUTED_FORMAT: Final[dict[str, tuple[str | None, int | None]]] = {
    "thermal_power": ("kW", 2),
    "thermal_power_raw": ("kW", 2),
    "temperature_spread": ("K", 1),
    "temperature_spread_raw": ("K", 1),
    "tv_tvbh_delta": ("K", 1),
    "tvbh_tr_delta": ("K", 1),
    "vorlauf_soll_tv_delta": ("K", 1),
    "tv_max": ("°C", 1),
    "system_diagnosis": (None, None),
    "subcooling": ("K", 1),
    "discharge_superheat": ("K", 1),
    "refrigerant_high_pressure": ("bar", 1),
    "refrigerant_low_pressure": ("bar", 1),
    "condensing_temp": ("°C", 1),
    "evaporating_temp": ("°C", 1),
    # COP and EER, unknown while the compressor does not run steadily
    "cop": (None, 2),
    "cop_raw": (None, 2),
    "eer": (None, 2),
    "eer_raw": (None, 2),
    # defrosts of the periods (the start of the last one follows from the counts)
    "defrost_count": (None, None),
    "defrost_count_today": (None, None),
    "defrost_count_month": (None, None),
    "defrost_count_30_days": (None, None),
    "defrost_count_season": (None, None),
    "defrost_time": ("min", 1),
    "defrost_time_today": ("min", 1),
    "defrost_time_month": ("min", 1),
    "defrost_time_30_days": ("min", 1),
    "defrost_time_season": ("min", 1),
}

type Line = dict[str, Any]
type LineListener = Callable[[list[Line]], None]


def dev_instance() -> bool:
    """Return True in a development build of Home Assistant (version with `dev`)."""
    return "dev" in HA_VERSION


def wall_offset(esp_now: int) -> float:
    """Return the offset that turns an (extended) ESP time into HA time in ms."""
    return time.time() * 1000 - esp_now


def format_state(state: object, unit: str | None, precision: int | None) -> str:
    """Return a decoded state as text, with its unit."""
    if state is None:
        return "—"
    if isinstance(state, bool):
        return "on" if state else "off"
    if isinstance(state, float):
        text = f"{state:.{precision}f}" if precision is not None else f"{state:g}"
    else:
        text = str(state)
    return f"{text} {unit}" if unit else text


def entity_name_key(platform: str | None, translation_key: str) -> str:
    """Return the translation key of an entity name, or '' without an entity."""
    if platform is None:
        return ""
    return f"component.{DOMAIN}.entity.{platform}.{translation_key}.name"


class LineBuilder:
    """Lines of one exchange of a bus, with times from the ESP clock."""

    def __init__(self, bus: Bus, now: int) -> None:
        """Initialize for a bus and the (extended) ESP time of the exchange."""
        self.bus = bus
        self.now = now
        self.offset = wall_offset(now)
        self.lines: list[Line] = []

    def _line(self, direction: str, esp: int, **fields: Any) -> Line:
        line: Line = {
            "bus": self.bus.value,
            "dir": direction,
            "time": round(self.offset + esp),
            "esp": esp,
            **fields,
        }
        self.lines.append(line)
        return line

    def frame(
        self,
        direction: str,
        esp: int,
        data: bytes,
        *,
        can_id: int | None = None,
        values: Iterable[dict[str, Any]] = (),
        event: dict[str, Any] | None = None,
    ) -> None:
        """Add a sent or received frame."""
        fields: dict[str, Any] = {"data": data.hex(" ").upper()}
        if can_id is not None:
            fields["can_id"] = f"{can_id:03X}"
        if values := list(values):
            fields["values"] = values
        if event is not None:
            fields["event"] = event
        self._line(direction, esp, **fields)

    def computed(
        self,
        states: Mapping[str, object],
        keys: Iterable[str],
        *,
        bus: Bus | None = None,
    ) -> None:
        """Add a line with the computed values among `keys` (sorted), if any.

        `bus` names the line for values of another bus (the water side).
        """
        values = [
            value_entry(
                key,
                entity_name_key("sensor", key),
                format_state(states.get(key), *COMPUTED_FORMAT[key]),
            )
            for key in sorted(keys)
            if key in COMPUTED_FORMAT
        ]
        if values:
            line = self._line(CALC, self.now, values=values)
            if bus is not None:
                line["bus"] = bus.value

    def event(self, kind: str, esp: int | None = None, **details: Any) -> None:
        """Add an event such as a request without answer (at `esp` or now)."""
        self._line(
            EVENT, self.now if esp is None else esp, event={"kind": kind, **details}
        )


def value_entry(key: str, name: str, text: str) -> dict[str, str]:
    """Return a decoded value of a line."""
    return {"key": key, "name": name, "value": text}


# Current state of the integration by bus: key -> value entry.
type StateProvider = Callable[[], Mapping[Bus, Mapping[str, dict[str, str]]]]


class BusLog:
    """Distribute the lines of the buses to the listening panels.

    Besides the lines of the exchanges it keeps the state of the integration
    (`STATE` lines): a changed entry is sent at once, and a new listener first
    gets the whole state, so that a recording starts with it.
    """

    def __init__(self) -> None:
        """Initialize without listeners."""
        self._listeners: list[tuple[frozenset[Bus], LineListener]] = []
        self._providers: list[StateProvider] = []
        self._states: dict[Bus, dict[str, dict[str, str]]] = {}

    def active(self, bus: Bus) -> bool:
        """Return True while a panel listens to the bus."""
        return any(bus in buses for buses, _ in self._listeners)

    def builder(self, bus: Bus, esp_now: int) -> LineBuilder | None:
        """Return a builder for an exchange, or None while nobody listens."""
        if not self.active(bus):
            return None
        return LineBuilder(bus, esp_now)

    @callback
    def async_subscribe(
        self, buses: Collection[Bus], listener: LineListener
    ) -> CALLBACK_TYPE:
        """Send the lines of the buses to `listener`."""
        item = (frozenset(buses), listener)
        self._listeners.append(item)
        self._collect()
        now = round(time.time() * 1000)
        for bus in item[0]:
            if entries := self._states.get(bus):
                listener([_state_line(bus, now, entries.values())])

        @callback
        def _remove() -> None:
            self._listeners.remove(item)

        return _remove

    @callback
    def async_add_state_provider(self, provider: StateProvider) -> CALLBACK_TYPE:
        """Add a source of state entries; its entries go when it is removed."""
        self._providers.append(provider)

        @callback
        def _remove() -> None:
            self._providers.remove(provider)
            self._states.clear()
            self._collect()

        return _remove

    @callback
    def async_update_state(self) -> None:
        """Read the state again and send the changed entries to the listeners."""
        if not self._listeners:
            return
        now = round(time.time() * 1000)
        for bus, changed in self._collect().items():
            line = _state_line(bus, now, changed)
            for buses, listener in list(self._listeners):
                if bus in buses:
                    listener([line])

    def _collect(self) -> dict[Bus, list[dict[str, str]]]:
        """Read the providers; return the changed entries by bus."""
        changed: dict[Bus, list[dict[str, str]]] = {}
        for provider in self._providers:
            for bus, entries in provider().items():
                known = self._states.setdefault(bus, {})
                for key, entry in entries.items():
                    if known.get(key) != entry:
                        known[key] = entry
                        changed.setdefault(bus, []).append(entry)
        return changed

    @callback
    def async_emit(self, builder: LineBuilder | None) -> None:
        """Hand the lines of an exchange to the listeners of its bus."""
        if builder is None or not builder.lines:
            return
        for buses, listener in list(self._listeners):
            if builder.bus in buses:
                listener(builder.lines)


def _state_line(bus: Bus, now: int, entries: Iterable[dict[str, str]]) -> Line:
    """Return a state line with the entries sorted by key."""
    return {
        "bus": bus.value,
        "dir": STATE,
        "time": now,
        "values": sorted(entries, key=lambda entry: entry["key"]),
    }


@callback
def bus_log(hass: HomeAssistant) -> BusLog:
    """Return the bus log of the integration."""
    if (log := hass.data.get(DATA_BUS_LOG)) is None:
        log = hass.data[DATA_BUS_LOG] = BusLog()
    return log
