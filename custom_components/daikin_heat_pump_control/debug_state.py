"""State of the integration in the bus log (`state` lines).

Everything that changes during a recording and can change an entity besides
the bus values: the defrost optimization, master and connections of the
bridges, why COP and EER are unknown, the values of the entities chosen in
the options, and the options themselves. The debugger shows the lines as
they are; it does not compute anything again.
"""

from datetime import timedelta
from typing import Any, Final

from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers.event import (
    EventStateChangedData,
    async_track_state_change_event,
    async_track_time_interval,
)

from .const import CONF_EXTERNAL_PREFIX, Bus
from .dashboard import EXTERNAL_VALUES, external_option
from .debug import bus_log, format_state, value_entry
from .device import master_status
from .runtime import DaikinConfigEntry

# How often the state is read while a panel or a recording listens.
INTERVAL: Final = timedelta(seconds=5)
UNKNOWN: Final = "—"


def _entry(key: str, text: str) -> dict[str, str]:
    """Return a state entry; it has no entity name (the debugger names it)."""
    return value_entry(key, "", text)


def _option_text(value: Any) -> str:
    if isinstance(value, list | tuple):
        return ", ".join(str(item) for item in value) or UNKNOWN
    if isinstance(value, dict):
        return ", ".join(f"{k}={v}" for k, v in sorted(value.items())) or UNKNOWN
    return format_state(value, None, None)


def state_entries(
    hass: HomeAssistant, entry: DaikinConfigEntry
) -> dict[Bus, dict[str, dict[str, str]]]:
    """Return the state of the integration, on the bus of the water side."""
    runtime = getattr(entry, "runtime_data", None)
    if runtime is None:
        return {}
    can = runtime.can
    bus = Bus.CAN if can is not None else Bus.UART
    entries: dict[str, dict[str, str]] = {}

    def add(key: str, text: str) -> None:
        entries[key] = _entry(key, text)

    if can is not None and can.has_defrost_switch:
        add("defrost_optimization", format_state(can.optimized_defrosting, None, None))
        add("defrost_optimization_active", format_state(can.defrost_active, None, None))
        saved = can.defrost_saved_mode
        add("defrost_saved_mode", saved if saved and saved != "standby" else UNKNOWN)
    master = master_status(entry)
    add("master", format_state(master["master"], None, None))
    add("clients", str(master["clients"]))
    for node in runtime.nodes.values():
        add(f"bridge_{node.title}", str(node.state))
    if (water := runtime.water) is not None:
        for key in ("cop", "eer"):
            if key in water.active:
                reason = water.attributes(key).get("reason")
                add(f"{key}_reason", reason or UNKNOWN)
    for value in EXTERNAL_VALUES:
        entity_id = entry.options.get(external_option(value))
        if not isinstance(entity_id, str) or not entity_id:
            continue
        state = hass.states.get(entity_id)
        if state is None or state.state in (STATE_UNKNOWN, STATE_UNAVAILABLE):
            text = UNKNOWN
        elif state.domain == "climate":
            # a thermostat gives its current or its target temperature
            raw = state.attributes.get(
                "current_temperature"
                if value.id == "room_temperature"
                else "temperature"
            )
            text = (
                UNKNOWN
                if raw is None
                else f"{raw} {hass.config.units.temperature_unit}"
            )
        else:
            unit = state.attributes.get("unit_of_measurement")
            text = f"{state.state} {unit}" if unit else state.state
        add(f"external_{value.id}", text)
    for key, value in sorted(entry.options.items()):
        if key.startswith(CONF_EXTERNAL_PREFIX):
            continue
        add(f"option_{key}", _option_text(value))
    return {bus: entries}


@callback
def async_track_debug_state(
    hass: HomeAssistant, entry: DaikinConfigEntry
) -> CALLBACK_TYPE:
    """Keep the state of the integration in the bus log; return the stop function."""
    log = bus_log(hass)
    remove_provider = log.async_add_state_provider(lambda: state_entries(hass, entry))

    @callback
    def _update(_arg: Any = None) -> None:
        log.async_update_state()

    stops = [
        remove_provider,
        async_track_time_interval(hass, _update, INTERVAL, cancel_on_shutdown=True),
    ]
    external = [
        entity_id
        for value in EXTERNAL_VALUES
        if isinstance(entity_id := entry.options.get(external_option(value)), str)
        and entity_id
    ]
    if external:

        @callback
        def _changed(_event: Event[EventStateChangedData]) -> None:
            _update()

        stops.append(async_track_state_change_event(hass, external, _changed))

    @callback
    def _stop() -> None:
        for stop in stops:
            stop()

    return _stop
