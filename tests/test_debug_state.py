"""State of the integration in the bus log."""

from typing import Any

from freezegun.api import FrozenDateTimeFactory

from custom_components.daikin_heat_pump_control.const import Bus
from custom_components.daikin_heat_pump_control.debug import BusLog, bus_log
from custom_components.daikin_heat_pump_control.debug_state import INTERVAL
from custom_components.daikin_heat_pump_control.debug_store import Values
from homeassistant.core import HomeAssistant

from helpers import daikin_entry, run_bus
from sim.esp import SimulatedEsp

METER = "sensor.meter"
ROOM = "climate.house"


def _values(line: dict[str, Any]) -> dict[str, str]:
    return {value["key"]: value["value"] for value in line["values"]}


def test_state_lines() -> None:
    """A new listener gets the whole state, later only the changed entries."""
    log = BusLog()
    state = {"a": "1", "b": "on"}
    remove = log.async_add_state_provider(
        lambda: {
            Bus.CAN: {
                key: {"key": key, "name": "", "value": value}
                for key, value in state.items()
            }
        }
    )
    lines: list[dict[str, Any]] = []
    log.async_subscribe({Bus.CAN}, lines.extend)
    assert len(lines) == 1
    assert lines[0]["dir"] == "state"
    assert "esp" not in lines[0]
    assert _values(lines[0]) == {"a": "1", "b": "on"}
    log.async_update_state()
    assert len(lines) == 1
    state["b"] = "off"
    log.async_update_state()
    assert _values(lines[1]) == {"b": "off"}
    # a listener of another bus gets nothing
    other: list[dict[str, Any]] = []
    log.async_subscribe({Bus.UART}, other.extend)
    log.async_update_state()
    assert other == []
    remove()
    assert log._states == {}


async def test_state_of_the_entry(
    hass: HomeAssistant, can_esp: SimulatedEsp, freezer: FrozenDateTimeFactory
) -> None:
    """Defrost optimization, master, bridges, external values and options."""
    hass.states.async_set(METER, "1500", {"unit_of_measurement": "W"})
    hass.states.async_set(
        ROOM, "heat", {"current_temperature": 21.5, "temperature": 22}
    )
    entry = daikin_entry(
        hass,
        can=can_esp,
        options={
            "indoor_unit": "141532",
            "external_electric_power": METER,
            "external_room_temperature": ROOM,
            "external_room_setpoint": ROOM,
            "flow_source": "can",
            "scan_interval": 30,
        },
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await run_bus(hass, freezer, 2)
    lines: list[dict[str, Any]] = []
    bus_log(hass).async_subscribe({Bus.CAN}, lines.extend)
    first = _values(lines[0])
    assert lines[0]["bus"] == "can"
    assert first["defrost_optimization"] == "on"
    assert first["defrost_saved_mode"] == "—"
    assert first["external_electric_power"] == "1500 W"
    assert first["external_room_temperature"] == "21.5 °C"
    assert first["external_room_setpoint"] == "22 °C"
    assert first["option_scan_interval"] == "30"
    assert first["option_flow_source"] == "can"
    assert "option_external_electric_power" not in first
    assert any(key.startswith("bridge_") for key in first)
    assert "master" in first
    assert "cop_reason" in first

    # an external entity is sent at once, the rest with the timer
    hass.states.async_set(METER, "unavailable")
    await hass.async_block_till_done()
    states = [line for line in lines if line["dir"] == "state"]
    assert _values(states[-1]) == {"external_electric_power": "—"}
    can = entry.runtime_data.can
    can.async_set_optimized_defrosting(False)
    await run_bus(hass, freezer, INTERVAL.total_seconds() + 1)
    assert any(
        _values(line).get("defrost_optimization") == "off"
        for line in lines
        if line["dir"] == "state"
    )
    assert await hass.config_entries.async_unload(entry.entry_id)


def test_state_values_in_their_own_group() -> None:
    """The store puts the state of the integration into the group "integration"."""
    values = Values()
    values.add_lines(
        [
            {
                "bus": "can",
                "dir": "state",
                "time": 1000,
                "values": [
                    {"key": "defrost_optimization", "name": "", "value": "on"},
                    {"key": "external_electric_power", "name": "", "value": "1.5 kW"},
                ],
            }
        ]
    )
    switch = values.series["can.defrost_optimization"].info()
    assert switch["group"] == "integration"
    assert switch["kind"] == "binary"
    power = values.series["can.external_electric_power"].info()
    assert power["kind"] == "number"
    assert power["unit"] == "kW"
