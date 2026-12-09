"""Tests for the time programs of the RoCon controller."""

from datetime import datetime
from typing import Any

from freezegun.api import FrozenDateTimeFactory
import pytest
from pytest_homeassistant.common import MockConfigEntry
from pytest_homeassistant.typing import WebSocketGenerator

from custom_components.daikin_heat_pump_control.bridge.protocol import CanFrame
from custom_components.daikin_heat_pump_control.logic.time_programs import (
    PROGRAMS,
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
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util

from helpers import (
    DOMAIN,
    ENTRY_ID,
    FULL_POLL,
    call_with_bus,
    daikin_entry,
    run_bus,
    state_of,
)
from sim.esp import SimulatedEsp
from sim.heat_pump import HeatPump

C = 0x180
R = 0x300
HOT_WATER_1 = "binary_sensor.daikin_can_time_program_hot_water_1"
CIRCULATION = "binary_sensor.daikin_can_time_program_circulation"
WRITES_TODAY = "sensor.daikin_can_writes_today"
STORED = f"{DOMAIN}.{ENTRY_ID}.time_programs"


# ------------------------------------------------------------------- logic


def test_frames_and_coding() -> None:
    """Registers, nodes and the coding of the cycles as on the bus."""
    hot_water = PROGRAMS["hot_water_1"]
    heating = PROGRAMS["heating_1"]
    assert read_frame(hot_water, 1, 0).hex(" ") == "31 00 fa 17 10 00 00"
    assert read_frame(heating, 10, 2).hex(" ") == "61 00 fa 14 a2 00 00"
    assert write_frame(hot_water, 9, 1, (85, 89)).hex(" ") == "30 00 fa 17 91 55 59"
    assert write_frame(heating, 1, 2, None).hex(" ") == "60 00 fa 14 12 80 80"
    assert decode(b"\x00\x60") == (0, 96)
    assert decode(b"\x80\x80") is None
    assert format_cycle((26, 89)) == "06:30–22:15"
    assert format_cycle((0, 96)) == "00:00–24:00"
    parsed = parse(bytes.fromhex("2200FA1A108000"))
    assert parsed is not None
    assert parsed.program.key == "circulation"
    assert parsed.missing
    assert parse(bytes.fromhex("D200FA16100060")) is None  # not a program
    assert parse(bytes.fromhex("D200FA17B00060")) is None  # no such day


def test_times_and_checks() -> None:
    """Times on the 15 minute grid; cycles in order without overlap."""
    assert parse_time("06:30") == 26
    assert parse_time("24:00") == 96
    for wrong in ("06:20", "25:00", "6", "24:15", "ab:cd"):
        with pytest.raises(InvalidCycles):
            parse_time(wrong)
    assert check([(20, 40), None, (40, 60)]) == ((20, 40), None, (40, 60))
    with pytest.raises(InvalidCycles, match="time_program_order"):
        check([(40, 20), None, None])
    with pytest.raises(InvalidCycles, match="time_program_overlap"):
        check([(20, 50), (40, 60), None])
    with pytest.raises(InvalidCycles, match="time_program_cycle_count"):
        check([(20, 40)])
    day = ((26, 89), None, (90, 94))
    assert running(day, 6 * 60 + 30)
    assert not running(day, 22 * 60 + 15)
    assert running(day, 23 * 60)
    assert not running(day, 6 * 60 + 29)


# ------------------------------------------------------------ integration


async def _setup(
    hass: HomeAssistant, esp: SimulatedEsp, enabled: tuple[str, ...] = ()
) -> MockConfigEntry:
    """Set up with the entities of some programs enabled."""
    entry = daikin_entry(hass, can=esp)
    registry = er.async_get(hass)
    for key in enabled:
        registry.async_get_or_create(
            "binary_sensor",
            DOMAIN,
            f"{ENTRY_ID}_can_time_program_{key}",
            config_entry=entry,
            suggested_object_id=f"daikin_can_time_program_{key}",
        )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def _programs(entry: MockConfigEntry) -> Any:
    assert entry.runtime_data.can is not None
    return entry.runtime_data.can.time_programs


async def test_entities_read_hourly(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """Enabled entities read their program and the clock of the controller."""
    await hass.config.async_set_time_zone("Europe/Berlin")
    entry = await _setup(hass, can_esp, ("hot_water_1", "circulation"))
    registry = er.async_get(hass)
    # disabled by default
    heating = registry.async_get("binary_sensor.daikin_can_time_program_heating_1")
    assert heating is not None
    assert heating.disabled_by is er.RegistryEntryDisabler.INTEGRATION
    assert state_of(hass, HOT_WATER_1) == "unavailable"
    await run_bus(hass, freezer, 60 + 30)
    programs = _programs(entry)
    # the controller's clock: 27.11.2026 12:30:45 local
    clock = datetime(2026, 11, 27, 12, 30, 45, tzinfo=dt_util.get_default_time_zone())
    expected = (clock - dt_util.now()).total_seconds() / 60
    assert abs(programs.offset_minutes - expected) <= 2
    assert abs((programs.now() - clock).total_seconds()) <= 120
    state = hass.states.get(HOT_WATER_1)
    assert state is not None
    assert state.state == "on"  # 00:00-24:00
    assert state.attributes["monday"] == ["00:00–24:00", None, None]
    assert state.attributes["sunday"] == ["00:00–24:00", None, None]
    # the circulation program is missing on this controller
    assert state_of(hass, CIRCULATION) == "unavailable"
    assert programs.present["circulation"] is False
    # the other programs are read as well, after the values
    assert programs.week("heating_1")[0] == ((26, 89), (90, 93), (93, 94))


async def test_panel_reads_and_follows(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """The shown program goes first; changes at the control panel are followed."""
    entry = await _setup(hass, can_esp)
    programs = _programs(entry)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id(
        {"type": f"{DOMAIN}/time_programs/subscribe", "program": "hot_water_2"}
    )
    assert (await client.receive_json())["success"]
    first = (await client.receive_json())["event"]
    assert first["programs"]["hot_water_2"]["days"][0] is None
    scheduler = entry.runtime_data.can.scheduler
    for _ in range(100):
        await run_bus(hass, freezer, 0.2)
        if programs.complete("hot_water_2"):
            break
    assert programs.complete("hot_water_2")
    # before the values and the other programs
    assert not programs.complete("heating_1")
    assert any(slot.last_activity is None for slot in scheduler._slots.values())
    await run_bus(hass, freezer, 90)
    state = programs.state()
    assert state["programs"]["heating_1"]["days"][0] == [[26, 89], [90, 93], [93, 94]]
    assert state["programs"]["heating_2"]["days"][5] == [[28, 92], None, None]
    assert state["programs"]["hot_water_2"]["days"][0] == [[20, 84], None, None]
    assert state["programs"]["circulation"]["present"] is False
    assert state["offset_minutes"] is not None

    # the control panel writes Saturday-Sunday of hot water 1
    esp_can = can_esp.can
    assert esp_can is not None
    changed: set[str] = set()
    for index, data in enumerate(("08 4F", "55 59", "80 80")):
        frame = bytes.fromhex(f"30 00 FA 17 9{index} {data}")
        changed |= programs.handle_frame(CanFrame(can_id=0x10A, data=frame))
    assert changed == {"time_programs", "time_program_hot_water_1"}
    week = programs.week("hot_water_1")
    assert week[5] == ((8, 79), (85, 89), None)
    assert week[6] == ((8, 79), (85, 89), None)
    assert week[0] == ((0, 96), None, None)
    # an answer to a block only tells its first day: not taken
    assert not programs.handle_frame(
        CanFrame(can_id=C, data=bytes.fromhex("2200FA17A0000F"))
    )


async def test_write_a_block(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """A block is written as the control panel does it and read back."""
    entry = await _setup(hass, can_esp, ("heating_1",))
    await run_bus(hass, freezer, 60 + 30)
    await call_with_bus(
        hass,
        freezer,
        hass.services.async_call(
            DOMAIN,
            "set_time_program",
            {
                "program": "heating_1",
                "days": "mon_fri",
                "cycles": [["05:45", "16:15"], None, ["21:30", "22:30"]],
            },
            blocking=True,
        ),
        seconds=6,
    )
    writes = [frame.data.hex(" ") for frame in heat_pump.can_writes]
    assert writes == [
        "60 00 fa 14 80 17 41",
        "60 00 fa 14 81 80 80",
        "60 00 fa 14 82 56 5a",
    ]
    week = _programs(entry).week("heating_1")
    assert week[0] == ((23, 65), None, (86, 90))
    assert week[4] == ((23, 65), None, (86, 90))
    assert week[5] == ((26, 89), (90, 93), (93, 94))
    state = hass.states.get(WRITES_TODAY)
    assert state is not None
    assert state.attributes["time_program_heating_1"] == 3
    # the controller copied the block into its days; the integration reads them
    await run_bus(hass, freezer, 10)
    assert heat_pump.can_registers[(R, (0xFA, 0x14, 0x30))] == bytes((23, 65))

    # unchanged: nothing written
    heat_pump.can_writes.clear()
    await call_with_bus(
        hass,
        freezer,
        _programs(entry).async_set(
            "heating_1", "monday", [["05:45", "16:15"], None, ["21:30", "22:30"]]
        ),
    )
    assert heat_pump.can_writes == []


async def test_write_errors(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """Invalid cycles, a missing program and a rejected write."""
    entry = await _setup(hass, can_esp, ("hot_water_1", "circulation"))
    await run_bus(hass, freezer, 60 + 30)
    programs = _programs(entry)
    with pytest.raises(ServiceValidationError) as err:
        await programs.async_set(
            "hot_water_1", "monday", [["06:10", "07:00"], None, None]
        )
    assert err.value.translation_key == "time_program_invalid_time"
    with pytest.raises(ServiceValidationError) as err:
        await programs.async_set(
            "hot_water_1", "monday", [["08:00", "07:00"], None, None]
        )
    assert err.value.translation_key == "time_program_order"
    with pytest.raises(ServiceValidationError) as err:
        await programs.async_set("bogus", "monday", [None, None, None])
    assert err.value.translation_key == "time_program_unknown"
    with pytest.raises(ServiceValidationError) as err:
        await programs.async_set("circulation", "monday", [None, None, None])
    assert err.value.translation_key == "time_program_missing"
    # the controller keeps its value
    for day in range(1, 11):
        heat_pump.can_read_only.add((C, (0xFA, 0x17, (day << 4))))
    with pytest.raises(HomeAssistantError) as error:
        await call_with_bus(
            hass,
            freezer,
            programs.async_set(
                "hot_water_1", "sunday", [["06:00", "22:00"], None, None]
            ),
            seconds=8,
        )
    assert error.value.translation_key == "write_rejected"


async def test_set_over_websocket(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """The panel writes a day; errors come back with their text key."""
    await _setup(hass, can_esp, ("hot_water_2",))
    await run_bus(hass, freezer, 60 + 30)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id(
        {
            "type": f"{DOMAIN}/time_programs/set",
            "program": "hot_water_2",
            "days": "saturday",
            "cycles": [["07:00", "21:00"], None, None],
        }
    )
    await run_bus(hass, freezer, 6)
    response = await client.receive_json()
    assert response["success"], response
    assert heat_pump.can_registers[(C, (0xFA, 0x18, 0x60))] == bytes((28, 84))
    await client.send_json_auto_id(
        {
            "type": f"{DOMAIN}/time_programs/set",
            "program": "hot_water_2",
            "days": "saturday",
            "cycles": [["09:00", "07:00"], None, None],
        }
    )
    response = await client.receive_json()
    assert not response["success"]
    assert response["error"]["translation_key"] == "time_program_order"


async def test_panel_open_before_the_bus(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """A read asked for before the bus is usable starts once it is."""
    entry = await _setup(hass, can_esp)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": f"{DOMAIN}/time_programs/subscribe"})
    assert (await client.receive_json())["success"]
    await run_bus(hass, freezer, FULL_POLL + 90)
    week = _programs(entry).week("heating_1")
    assert week[0] == ((26, 89), (90, 93), (93, 94))


async def test_stored_weeks_after_a_restart(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """The weeks last read are shown at once and read again later."""
    day = [[20, 80], None, None]
    hass_storage[STORED] = {
        "version": 1,
        "key": STORED,
        "data": {
            "hot_water_1": {"present": True, "days": [day] * 7},
            "circulation": {"present": False, "days": [None] * 7},
        },
    }
    entry = await _setup(hass, can_esp, ("hot_water_1",))
    programs = _programs(entry)
    assert programs.week("hot_water_1")[0] == ((20, 80), None, None)
    assert programs.present["circulation"] is False
    assert programs.week("heating_1")[0] is None
    # read again after the first round of the polling
    await run_bus(hass, freezer, FULL_POLL + 30)
    assert programs.week("hot_water_1")[0] == ((0, 96), None, None)
    await run_bus(hass, freezer, 15)
    stored = hass_storage[STORED]["data"]
    assert stored["hot_water_1"]["days"][0] == [[0, 96], None, None]


async def test_views_are_counted(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
) -> None:
    """Shown dashboards and programs count while their subscriptions last."""
    entry = await _setup(hass, can_esp)
    scheduler = entry.runtime_data.can.scheduler
    programs = _programs(entry)
    first = await hass_ws_client(hass)
    second = await hass_ws_client(hass)
    for client in (first, second):
        await client.send_json_auto_id({"type": f"{DOMAIN}/dashboard/subscribe"})
        assert (await client.receive_json())["success"]
    await second.send_json_auto_id(
        {"type": f"{DOMAIN}/time_programs/subscribe", "program": "circulation"}
    )
    assert (await second.receive_json())["success"]
    await second.receive_json()
    assert scheduler.dashboard_visible
    assert programs.pending(True)
    await second.close()
    await hass.async_block_till_done()
    assert scheduler.dashboard_visible
    assert not programs.pending(True)
    await first.close()
    await hass.async_block_till_done()
    assert not scheduler.dashboard_visible
