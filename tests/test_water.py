"""Values of the water side: the sources of Tv and Tr and the device."""

from typing import Any

from freezegun.api import FrozenDateTimeFactory
import pytest
from pytest_homeassistant.components.repairs import (
    process_repair_fix_flow,
    start_repair_fix_flow,
)
from pytest_homeassistant.typing import ClientSessionGenerator

from custom_components.daikin_heat_pump_control import water
from custom_components.daikin_heat_pump_control.const import DOMAIN, Bus
from custom_components.daikin_heat_pump_control.dashboard import (
    dashboard_entities,
    row_buses,
)
from custom_components.daikin_heat_pump_control.water import (
    Sources,
    needed_inputs,
    water_display,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers import (
    device_registry as dr,
    entity_registry as er,
    issue_registry as ir,
)
from homeassistant.setup import async_setup_component

from helpers import ENTRY_ID, daikin_entry, run_bus, state_of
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
    entry = await _setup(hass, both_esp, flow_source="uart")
    await run_bus(hass, freezer, FULL_POLL)
    state = hass.states.get(SPREAD)
    assert state is not None
    assert state.state == "4.7"  # UART 29.7 - CAN 25.0
    assert state.attributes["flow_source"] == "uart"
    assert state.attributes["return_source"] == "can"
    assert state_of(hass, TV_MAX) == "29.7"
    # the dashboard names the bus of each row
    assert row_buses(entry) == {
        "tv": "uart",
        "tv_uart": "can",
        "tr": "can",
        "tr_uart": "uart",
        "tvbh": "can",
        "tvbh_uart": "uart",
    }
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


async def test_water_step_only_with_both_buses(
    hass: HomeAssistant, both_esp: SimulatedEsp, can_esp: SimulatedEsp
) -> None:
    """The flow and return options are a menu entry only with both buses."""
    entry = await _setup(hass, both_esp)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["menu_options"] == ["bus", "water", "dashboard"]
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "water"}
    )
    defaults = {str(key): key.default() for key in result["data_schema"].schema}
    assert defaults == {
        "flow_source": "can",
        "return_source": "can",
        "tvbh_source": "can",
    }
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {**defaults, "return_source": "uart"}
    )
    assert entry.options["return_source"] == "uart"
    assert entry.options["outdoor_unit"] == "RRLQ008CAV3"
    await hass.async_block_till_done()

    # showing the other bus is part of the dashboard step
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "dashboard"}
    )
    schema = result["data_schema"].schema
    assert [str(key) for key in schema] == [
        "show_panel",
        "show_debug_panel",
        "show_cop",
        "smoothing",
        "flow_show_other",
        "return_show_other",
        "tvbh_show_other",
        "external",
        "info_rows",
    ]
    assert {
        str(key): key.default() for key in schema if str(key).endswith("_show_other")
    } == {
        "flow_show_other": True,
        "return_show_other": True,
        "tvbh_show_other": True,
    }
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {
            "show_panel": True,
            "show_debug_panel": False,
            "info_rows": ["error_code"],
            "external": {},
            "flow_show_other": True,
            "return_show_other": False,
            "tvbh_show_other": True,
        },
    )
    assert entry.options["return_show_other"] is False
    assert entry.options["return_source"] == "uart"
    await hass.async_block_till_done()
    await hass.config_entries.async_unload(entry.entry_id)
    await hass.config_entries.async_remove(entry.entry_id)

    can_only = daikin_entry(hass, can=can_esp)
    assert await hass.config_entries.async_setup(can_only.entry_id)
    await hass.async_block_till_done()
    result = await hass.config_entries.options.async_init(can_only.entry_id)
    assert result["menu_options"] == ["bus", "dashboard"]
    assert row_buses(can_only) == {}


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
        {"tvbh_tr_delta"}, Sources(Bus.UART, Bus.UART, Bus.UART), Bus.UART, Bus.UART
    ) == {"tv_bh", "tr"}
    assert water.source_option("uart") is Bus.UART
    assert water.source_option(None) is Bus.CAN


@pytest.mark.parametrize(
    ("indoor", "source", "show"),
    [
        ("141532", Bus.CAN, True),  # HPSU compact V4: own sensors on each bus
        ("RHSX08P50D", Bus.UART, False),  # Ultra: the same sensors
        (None, Bus.CAN, True),  # no indoor unit chosen
    ],
)
def test_display_defaults(indoor: str | None, source: Bus, show: bool) -> None:
    """Without stored options the indoor unit sets source and second bus."""
    display = water_display({}, indoor, can=True, uart=True)
    assert display.sources == Sources(source, source, source)
    assert display.show_other == {"tv": show, "tr": show, "tvbh": show}


def test_display_options() -> None:
    """Stored options win; the source is always shown; one bus is the source.

    Showing the other bus is for the dashboard only; the entities are
    disabled by default only for the CAN readings of shared sensors.
    """
    display = water_display(
        {"flow_source": "uart", "flow_show_other": False},
        "141532",
        can=True,
        uart=True,
    )
    assert display.sources == Sources(Bus.UART, Bus.CAN, Bus.CAN)
    assert not display.shown("tv", Bus.CAN)
    assert display.disabled_by_default() == {Bus.CAN: set(), Bus.UART: set()}
    shared = water_display({}, "RHSX08P50D", can=True, uart=True)
    assert shared.disabled_by_default() == {
        Bus.CAN: {"tv", "tr", "tvbh"},
        Bus.UART: set(),
    }
    shared_can = water_display(
        {"flow_source": "can"}, "RHSX08P50D", can=True, uart=True
    )
    assert shared_can.disabled_by_default() == {
        Bus.CAN: {"tr", "tvbh"},
        Bus.UART: set(),
    }
    only_uart = water_display({"flow_source": "can"}, None, can=False, uart=True)
    assert only_uart.sources == Sources(Bus.UART, Bus.UART, Bus.UART)


async def test_shared_sensors(
    hass: HomeAssistant, both_esp: SimulatedEsp, freezer: FrozenDateTimeFactory
) -> None:
    """Ultra/ECH2O: UART is the source, new CAN readings are disabled."""
    registry = er.async_get(hass)
    entry = daikin_entry(
        hass,
        can=both_esp,
        uart=both_esp,
        options={**OPTIONS, "indoor_unit": "RHSX08P50D"},
    )
    # an installation from before: the CAN reading of Tv was enabled and stays
    can_tv = registry.async_get_or_create(
        "sensor", DOMAIN, f"{ENTRY_ID}_can_tv", config_entry=entry
    ).entity_id
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await run_bus(hass, freezer, FULL_POLL)
    entity = registry.async_get(can_tv)
    assert entity is not None
    assert entity.disabled_by is None
    for key in ("tr", "tvbh"):
        entity_id = registry.async_get_entity_id(
            "sensor", DOMAIN, f"{ENTRY_ID}_can_{key}"
        )
        assert entity_id is not None
        entity = registry.async_get(entity_id)
        assert entity is not None
        assert entity.disabled_by is er.RegistryEntryDisabler.INTEGRATION, key
    state = hass.states.get(SPREAD)
    assert state is not None
    assert state.state == "3.0"  # UART 29.7 - 26.7
    assert state.attributes["flow_source"] == "uart"
    entities = dashboard_entities(hass, entry)
    assert entities["tv"] == "sensor.daikin_uart_tv"
    assert "tv_uart" not in entities  # the second bus is not shown


async def test_show_other_only_for_the_dashboard(
    hass: HomeAssistant, both_esp: SimulatedEsp
) -> None:
    """Hiding the other bus leaves the entities; ones disabled for it come back."""
    registry = er.async_get(hass)
    entry = daikin_entry(
        hass,
        can=both_esp,
        uart=both_esp,
        options={
            **OPTIONS,
            "indoor_unit": "141532",
            "return_source": "uart",
            "flow_show_other": False,
            "return_show_other": False,
            "tvbh_show_other": False,
        },
    )
    hass.config_entries.async_update_entry(
        entry, data={**entry.data, "water_display_applied": {"tv": ["can", False]}}
    )
    # disabled by an earlier version because the other bus was not shown
    for unique_id in ("uart_tv", "can_tr", "uart_tv_bh"):
        registry.async_get_or_create(
            "sensor",
            DOMAIN,
            f"{ENTRY_ID}_{unique_id}",
            config_entry=entry,
            disabled_by=er.RegistryEntryDisabler.INTEGRATION,
        )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    for unique_id in ("uart_tv", "can_tr", "uart_tv_bh"):
        entity_id = registry.async_get_entity_id(
            "sensor", DOMAIN, f"{ENTRY_ID}_{unique_id}"
        )
        assert entity_id is not None
        entity = registry.async_get(entity_id)
        assert entity is not None
        assert entity.disabled_by is None, unique_id
    assert "water_display_applied" not in entry.data
    entities = dashboard_entities(hass, entry)
    assert "tv_uart" not in entities
    assert "tr_uart" not in entities


async def test_source_disabled_repair(
    hass: HomeAssistant,
    hass_client: ClientSessionGenerator,
    both_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
) -> None:
    """A disabled source raises an issue; it offers the other bus or enabling."""
    entry = await _setup(hass, both_esp)
    registry = er.async_get(hass)
    issues = ir.async_get(hass)
    issue_id = f"source_disabled_{ENTRY_ID}_tv"
    assert issues.async_get_issue(DOMAIN, issue_id) is None
    registry.async_update_entity(
        "sensor.daikin_can_tv", disabled_by=er.RegistryEntryDisabler.USER
    )
    await hass.async_block_till_done()
    issue = issues.async_get_issue(DOMAIN, issue_id)
    assert issue is not None
    assert issue.translation_placeholders == {
        "value": "TV",
        "bus": "CAN",
        "other": "UART",
        "entity": "sensor.daikin_can_tv",
    }
    # still computed with the source
    await run_bus(hass, freezer, FULL_POLL)
    assert state_of(hass, SPREAD) == "5.0"

    assert await async_setup_component(hass, "repairs", {})
    client = await hass_client()
    flow = await start_repair_fix_flow(client, DOMAIN, issue_id)
    assert flow["menu_options"] == ["use_other", "enable_entity"]
    result = await process_repair_fix_flow(
        client, flow["flow_id"], {"next_step_id": "enable_entity"}
    )
    assert result["type"] == "create_entry"
    entity = registry.async_get("sensor.daikin_can_tv")
    assert entity is not None
    assert entity.disabled_by is None
    await hass.async_block_till_done()
    assert issues.async_get_issue(DOMAIN, issue_id) is None

    # the other way: UART as source
    registry.async_update_entity(
        "sensor.daikin_can_tv", disabled_by=er.RegistryEntryDisabler.USER
    )
    await hass.async_block_till_done()
    flow = await start_repair_fix_flow(client, DOMAIN, issue_id)
    result = await process_repair_fix_flow(
        client, flow["flow_id"], {"next_step_id": "use_other"}
    )
    assert result["type"] == "create_entry"
    assert entry.options["flow_source"] == "uart"
    await hass.async_block_till_done()
    assert issues.async_get_issue(DOMAIN, issue_id) is None


async def test_no_circulation_pump(hass: HomeAssistant, both_esp: SimulatedEsp) -> None:
    """An indoor unit that does not know its pump has no pump entities on CAN.

    The water pump of UART runs the animation and shows in the box of the
    circulation pump.
    """
    registry = er.async_get(hass)
    entry = daikin_entry(
        hass,
        can=both_esp,
        uart=both_esp,
        options={
            "outdoor_unit": "RRGA08DAV3",
            "uart_protocol": "i",
            "indoor_unit": "RHSX08P50D",
        },
    )
    old = registry.async_get_or_create(
        "sensor", DOMAIN, f"{ENTRY_ID}_can_circulation_pump", config_entry=entry
    ).entity_id
    old_boiler = registry.async_get_or_create(
        "binary_sensor",
        DOMAIN,
        f"{ENTRY_ID}_can_status_kesselpumpe",
        config_entry=entry,
    ).entity_id
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert registry.async_get(old) is None
    assert registry.async_get(old_boiler) is None
    for bus in ("can", "uart"):
        unique_id = f"{ENTRY_ID}_{bus}_circulation_pump"
        for domain in ("sensor", "binary_sensor"):
            assert registry.async_get_entity_id(domain, DOMAIN, unique_id) is None
    entities = dashboard_entities(hass, entry)
    assert entities["pump_running"] == "binary_sensor.daikin_uart_water_pump"
    assert entities["circulation_pump"] == "binary_sensor.daikin_uart_water_pump"
    # the flow rate stays
    assert "flow_rate" in entities
