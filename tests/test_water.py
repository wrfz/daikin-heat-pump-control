"""Values of the water side: the sources of Tv and Tr and the device."""

from typing import Any

from freezegun.api import FrozenDateTimeFactory
import pytest

from custom_components.daikin_heat_pump_control import water
from custom_components.daikin_heat_pump_control.const import DOMAIN, Bus
from custom_components.daikin_heat_pump_control.water import Sources, needed_inputs
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er

from helpers import ENTRY_ID, daikin_entry, options_step, run_bus, state_of
from sim.esp import SimulatedEsp
from sim.heat_pump import HeatPump

OPTIONS = {"outdoor_unit": "RRLQ008CAV3", "uart_protocol": "i"}
SPREAD = "sensor.daikin_heat_pump_temperature_spread"
TV_MAX = "sensor.daikin_heat_pump_tv_max"
# Time until every value was read once.
FULL_POLL = 30


async def _setup(hass: HomeAssistant, esp: SimulatedEsp, **options: Any) -> Any:
    entry = daikin_entry(hass, can=esp, uart=esp, options={**OPTIONS, **options})
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def _requests(heat_pump: HeatPump, register: int) -> int:
    return heat_pump.uart_requests.count(register)


async def test_sources_can(
    hass: HomeAssistant, both_esp: SimulatedEsp, freezer: FrozenDateTimeFactory
) -> None:
    """By default Tv and Tr come from CAN; the values sit at one device."""
    await _setup(hass, both_esp)
    await run_bus(hass, freezer, FULL_POLL)
    state = hass.states.get(SPREAD)
    assert state is not None
    assert state.state == "5.0"  # CAN 30.0 - 25.0
    assert state.attributes["flow_source"] == "can"
    assert state.attributes["return_source"] == "can"
    assert state_of(hass, TV_MAX) == "30.0"
    entity = er.async_get(hass).async_get(SPREAD)
    assert entity is not None
    assert entity.unique_id == f"{ENTRY_ID}_can_temperature_spread"
    device = dr.async_get(hass).async_get(entity.device_id or "")
    assert device is not None
    assert device.identifiers == {(DOMAIN, f"{ENTRY_ID}_heat_pump")}


async def test_flow_from_uart(
    hass: HomeAssistant,
    both_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """Tv from UART: the spread mixes the buses and 0x61 is asked more often.

    0x61 is due 2 s after its answer instead of 5 s; waiting for the other
    registers, it is asked about every 2 to 3 s.
    """
    await _setup(hass, both_esp, flow_source="uart")
    await run_bus(hass, freezer, FULL_POLL)
    state = hass.states.get(SPREAD)
    assert state is not None
    assert state.state == "4.7"  # UART 29.7 - CAN 25.0
    assert state.attributes["flow_source"] == "uart"
    assert state.attributes["return_source"] == "can"
    assert state_of(hass, TV_MAX) == "29.7"
    count = _requests(heat_pump, 0x61)
    await run_bus(hass, freezer, 20)
    assert _requests(heat_pump, 0x61) >= count + 6


async def test_return_from_uart(
    hass: HomeAssistant,
    both_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """Tr from UART; Tv and its maximum stay on CAN, 0x61 keeps its 5 s."""
    await _setup(hass, both_esp, return_source="uart")
    await run_bus(hass, freezer, FULL_POLL)
    assert state_of(hass, SPREAD) == "3.3"  # CAN 30.0 - UART 26.7
    assert state_of(hass, TV_MAX) == "30.0"
    count = _requests(heat_pump, 0x61)
    await run_bus(hass, freezer, 20)
    assert _requests(heat_pump, 0x61) <= count + 4


async def test_uart_duplicates_removed(
    hass: HomeAssistant, both_esp: SimulatedEsp
) -> None:
    """With both buses the values of the package of UART leave the registry."""
    registry = er.async_get(hass)
    entry = daikin_entry(hass, can=both_esp, uart=both_esp, options=OPTIONS)
    duplicate = registry.async_get_or_create(
        "sensor",
        DOMAIN,
        f"{ENTRY_ID}_uart_temperature_spread",
        config_entry=entry,
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert registry.async_get(duplicate.entity_id) is None
    assert registry.async_get(SPREAD) is not None


async def test_source_options_only_with_both_buses(
    hass: HomeAssistant, both_esp: SimulatedEsp, can_esp: SimulatedEsp
) -> None:
    """The sources are chosen only when CAN and UART both run."""
    entry = await _setup(hass, both_esp)
    result = await options_step(hass, entry, "bus")
    fields = {
        str(key) for key in result["data_schema"].schema["error_checks"].schema.schema
    }
    assert {"flow_source", "return_source"} <= fields
    await hass.config_entries.async_unload(entry.entry_id)
    await hass.config_entries.async_remove(entry.entry_id)

    can_only = daikin_entry(hass, can=can_esp)
    assert await hass.config_entries.async_setup(can_only.entry_id)
    await hass.async_block_till_done()
    result = await options_step(hass, can_only, "bus")
    fields = {
        str(key) for key in result["data_schema"].schema["error_checks"].schema.schema
    }
    assert "flow_source" not in fields


@pytest.mark.parametrize(
    ("sources", "bus", "expected"),
    [
        (Sources(), Bus.UART, set()),
        (Sources(flow=Bus.UART), Bus.UART, {"tv"}),
        (Sources(ret=Bus.UART), Bus.CAN, {"tv", "tvbh"}),
    ],
)
def test_needed_inputs(sources: Sources, bus: Bus, expected: set[str]) -> None:
    """Tv and Tr come from their sources, the rest from the main bus."""
    assert needed_inputs({"tv_tvbh_delta"}, sources, bus, Bus.CAN) == expected


def test_uart_only_inputs() -> None:
    """Without CAN every input comes from UART."""
    assert needed_inputs(
        {"tvbh_tr_delta"}, Sources(Bus.UART, Bus.UART), Bus.UART, Bus.UART
    ) == {"tv_bh", "tr"}
    assert water.source_option("uart") is Bus.UART
    assert water.source_option(None) is Bus.CAN
