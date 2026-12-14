"""Tests for the bus log of the debug panel."""

import asyncio
from typing import Any

from freezegun.api import FrozenDateTimeFactory
import pytest
from pytest_homeassistant.typing import WebSocketGenerator

from custom_components.daikin_heat_pump_control.can.table import Platform
from custom_components.daikin_heat_pump_control.const import Bus
from custom_components.daikin_heat_pump_control.coordinator import _entity_platform
from custom_components.daikin_heat_pump_control.debug import (
    BusLog,
    LineBuilder,
    bus_log,
    entity_name_key,
    format_state,
)
from homeassistant.core import HomeAssistant

from helpers import daikin_entry, run_bus, setup_can
from sim.esp import SimulatedEsp
from sim.heat_pump import HeatPump, SimCanFrame
from sim.indoor import hpsu_0x61, i_frame, load_s

FULL_POLL = 30
TV_REGISTER = (0xFA, 0xC0, 0xFC)
NAME_TV = "component.daikin_heat_pump_control.entity.sensor.tv.name"


def _collect(hass: HomeAssistant, *buses: Bus) -> list[dict[str, Any]]:
    lines: list[dict[str, Any]] = []
    bus_log(hass).async_subscribe(set(buses), lines.extend)
    return lines


def _events(lines: list[dict[str, Any]], kind: str) -> list[dict[str, Any]]:
    return [line for line in lines if line.get("event", {}).get("kind") == kind]


async def _setup_uart(hass: HomeAssistant, esp: SimulatedEsp) -> Any:
    entry = daikin_entry(
        hass, uart=esp, options={"outdoor_unit": "RRLQ008CAV3", "uart_protocol": "i"}
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def test_format_state() -> None:
    """Decoded states become text with their unit."""
    assert format_state(None, "°C", 1) == "—"
    assert format_state(True, None, None) == "on"
    assert format_state(False, None, None) == "off"
    assert format_state(29.75, "°C", 1) == "29.8 °C"
    assert format_state(0.5, None, None) == "0.5"
    assert format_state(3, "min", None) == "3 min"
    assert format_state("heating", None, None) == "heating"


def test_entity_names() -> None:
    """Values with an entity get the translation key of its name."""
    assert _entity_platform(Platform.INTERNAL) is None
    assert _entity_platform(Platform.ENUM) == "sensor"
    assert _entity_platform(Platform.NUMBER) == "number"
    assert entity_name_key(None, "tv") == ""
    assert entity_name_key("sensor", "tv") == NAME_TV


def test_no_lines_without_listener() -> None:
    """Without a listener no builder is made; a listener gets only its buses."""
    log = BusLog()
    assert log.builder(Bus.CAN, 0) is None
    received: list[dict[str, Any]] = []
    remove = log.async_subscribe({Bus.UART}, received.extend)
    assert log.builder(Bus.CAN, 0) is None
    builder = log.builder(Bus.UART, 1000)
    assert isinstance(builder, LineBuilder)
    builder.frame("rx", 1000, b"\x40\x00")
    log.async_emit(builder)
    log.async_emit(None)
    assert [line["data"] for line in received] == ["40 00"]
    remove()
    assert not log.active(Bus.UART)


def test_computed_cop_and_defrosts() -> None:
    """COP, EER and the defrosts of the periods are logged like the other computed values."""
    log = BusLog()
    received: list[dict[str, Any]] = []
    log.async_subscribe({Bus.CAN}, received.extend)
    builder = log.builder(Bus.CAN, 0)
    assert builder is not None
    states = {
        "cop": 3.456,
        "eer_raw": None,
        "defrost_count_today": 2,
        "defrost_time_today": 4.25,
        "last_defrost": "2026-12-11T16:03:19+01:00",
    }
    builder.computed(states, states)
    log.async_emit(builder)
    values = {value["key"]: value["value"] for value in received[0]["values"]}
    assert values == {
        "cop": "3.46",
        "eer_raw": "—",
        "defrost_count_today": "2",
        "defrost_time_today": "4.2 min",
    }


async def test_can_lines(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """Requests, answers with their value, unknown frames and lost requests."""
    heat_pump.can_silent.add((0x300, (0xFA, 0x0A, 0x0C)))
    lines = _collect(hass, Bus.CAN)
    await setup_can(hass, can_esp)
    await run_bus(hass, freezer, FULL_POLL + 3)

    assert {line["bus"] for line in lines} == {"can"}
    sent = [line for line in lines if line["dir"] == "tx"]
    assert sent
    assert all(line["can_id"] == "680" for line in sent)
    tv = [
        line
        for line in lines
        if line["dir"] == "rx"
        and any(value["key"] == "tv" for value in line.get("values", ()))
    ]
    assert tv
    value = tv[0]["values"][0]
    assert value["name"] == NAME_TV
    assert value["value"].startswith("30")
    assert value["value"].endswith("°C")
    assert tv[0]["can_id"] == "180"
    assert tv[0]["data"].count(" ") == 6
    assert all(line["time"] > 1_000_000_000_000 for line in lines)
    assert [line["event"]["key"] for line in _events(lines, "no_answer")] == ["t_ext"]

    assert can_esp.can is not None
    can_esp.can.inject(SimCanFrame(can_id=0x10A, data=bytes.fromhex("3100FA06950000")))
    can_esp.can.dropped += 2
    await run_bus(hass, freezer, 0.4)
    unknown = [line for line in _events(lines, "unknown") if line["can_id"] == "10A"]
    assert unknown[-1]["data"] == "31 00 FA 06 95 00 00"
    assert [line["event"]["count"] for line in _events(lines, "overflow")] == [2]


async def test_can_implausible(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """An implausible value is marked."""
    heat_pump.set_can(0x180, TV_REGISTER, b"\x00\x00")
    lines = _collect(hass, Bus.CAN)
    await setup_can(hass, can_esp)
    await run_bus(hass, freezer, FULL_POLL)
    implausible = _events(lines, "implausible")
    assert implausible
    assert implausible[0]["event"]["key"] == "tv"
    assert implausible[0]["values"][0]["value"] == "—"


async def test_uart_lines(
    hass: HomeAssistant,
    uart_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """Requests, answers with their values and the faults of the UART."""
    heat_pump.uart_silent.add(0x21)
    lines = _collect(hass, Bus.UART)
    await _setup_uart(hass, uart_esp)
    await run_bus(hass, freezer, 12, step=0.1)

    assert {line["bus"] for line in lines} == {"uart"}
    sent = [line["data"] for line in lines if line["dir"] == "tx"]
    assert "03 40 61 5B" in sent
    answer = next(
        line
        for line in lines
        if line["dir"] == "rx" and line["data"].startswith("40 61")
    )
    values = {value["key"]: value for value in answer["values"]}
    assert values["tv"]["value"] == "29.7 °C"
    assert values["tv"]["name"] == NAME_TV
    assert "event" not in answer
    assert {line["event"]["register"] for line in _events(lines, "no_answer")} == {"21"}

    bad = bytearray(hpsu_0x61(tv=35.0))
    bad[-1] ^= 0xFF
    for answer_bytes in (bytes(bad), i_frame(0x62, bytes(17)), b"\x15\xea"):
        heat_pump.uart_next_answer[0x61] = answer_bytes
        await run_bus(hass, freezer, 6, step=0.1)
    assert _events(lines, "dropped")[-1]["data"].startswith("40 61")
    assert _events(lines, "unknown")[-1]["event"]["register"] == "62"
    assert _events(lines, "nak")[-1]["event"]["register"] == "61"

    assert uart_esp.uart is not None
    for client in uart_esp.uart.readers.overflows:
        uart_esp.uart.readers.overflows[client] += 3
    await run_bus(hass, freezer, 0.3, step=0.1)
    assert [line["event"]["count"] for line in _events(lines, "overflow")] == [3]


async def test_uart_s_checksum(
    hass: HomeAssistant,
    uart_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """An S answer with a wrong checksum is used and marked."""
    load_s(heat_pump)
    heat_pump.uart_bad_checksum.add(0x54)
    lines = _collect(hass, Bus.UART)
    entry = daikin_entry(
        hass,
        uart=uart_esp,
        options={"outdoor_unit": "RRLQ008BAV3", "uart_protocol": "s"},
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await run_bus(hass, freezer, 3, step=0.1)
    checksum = _events(lines, "checksum")
    assert checksum
    assert checksum[0]["values"]


async def test_uart_detection_lines(
    hass: HomeAssistant, uart_esp: SimulatedEsp, freezer: FrozenDateTimeFactory
) -> None:
    """The bytes of the protocol detection are logged as such."""
    lines = _collect(hass, Bus.UART)
    entry = daikin_entry(hass, uart=uart_esp, options={"outdoor_unit": "RRLQ008CAV3"})
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await run_bus(hass, freezer, 1, step=0.1)
    assert any(line["dir"] == "tx" for line in lines)
    assert _events(lines, "detection")


async def test_short_payload_line(
    hass: HomeAssistant,
    uart_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """A register with too few bytes for a value is marked."""
    heat_pump.set_uart_frame(i_frame(0x61, bytes(4)))
    lines = _collect(hass, Bus.UART)
    await _setup_uart(hass, uart_esp)
    await run_bus(hass, freezer, 3, step=0.1)
    short = _events(lines, "short_payload")
    assert short
    assert "tv" in short[0]["event"]["key"]


async def test_websocket(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    both_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
) -> None:
    """The panel asks for the buses and receives the new lines of a bus."""
    entry = daikin_entry(
        hass,
        can=both_esp,
        uart=both_esp,
        options={
            "outdoor_unit": "RRLQ008CAV3",
            "uart_protocol": "i",
            "indoor_unit": "141532",
            "show_debug_panel": True,
        },
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await run_bus(hass, freezer, 0.4, step=0.1)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "daikin_heat_pump_control/debug/info"})
    response = await client.receive_json()
    assert response["result"]["buses"] == ["can", "uart"]
    assert response["result"]["frontend"] is not None
    device = response["result"]["device"]
    assert device["indoor_unit"] == "141532"
    assert device["indoor_unit_name"] == (
        "Rotex HPSU compact V4 · 508 (H/C) DB · 500 l · 141532"
    )
    assert device["outdoor_unit"] == "RRLQ008CAV3"
    assert device["uart_protocol"] == "i"
    assert device["indoor_unit_protocol"] == "i"
    assert device["rocon_software"] is None
    assert device["rocon_c0b4"] is None
    assert device["master"] is True
    assert device["bridges"][0]["buses"] == ["can", "uart"]
    assert device["survey"] is None
    # the estimate of the outdoor unit gives the electric power of the COP
    assert device["electric_power"] is True
    assert device["integration"]

    await client.send_json_auto_id(
        {
            "type": "daikin_heat_pump_control/debug/lines/subscribe",
            "buses": ["uart"],
        }
    )
    response = await client.receive_json()
    assert response["success"]
    subscription = response["id"]
    # the data store takes the lines of both buses
    assert bus_log(hass).active(Bus.UART)
    assert bus_log(hass).active(Bus.CAN)
    await run_bus(hass, freezer, 1, step=0.1)
    async with asyncio.timeout(5):
        while (event := await client.receive_json())["id"] != subscription:
            pass
    assert {line["bus"] for line in event["event"]["lines"]} == {"uart"}

    assert await hass.config_entries.async_unload(entry.entry_id)
    await client.send_json_auto_id({"type": "daikin_heat_pump_control/debug/info"})
    while (response := await client.receive_json())["id"] == subscription:
        pass
    assert response["error"]["code"] == "not_loaded"


@pytest.mark.parametrize(
    "message",
    [
        {"type": "daikin_heat_pump_control/debug/info"},
        {"type": "daikin_heat_pump_control/debug/lines/subscribe", "buses": ["can"]},
    ],
)
async def test_websocket_admin_only(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_read_only_access_token: str,
    can_esp: SimulatedEsp,
    message: dict[str, Any],
) -> None:
    """Only admins read the bus log."""
    await setup_can(hass, can_esp)
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json_auto_id(message)
    response = await client.receive_json()
    assert response["error"]["code"] == "unauthorized"
