"""Register history of the debugger and the register tab commands."""

from pathlib import Path
from typing import Any

from freezegun.api import FrozenDateTimeFactory
import pytest
from pytest_homeassistant.typing import WebSocketGenerator

from custom_components.daikin_heat_pump_control import debug_registers
from custom_components.daikin_heat_pump_control.debug_registers import (
    Registers,
    known_bytes,
)
from homeassistant.core import HomeAssistant

from helpers import daikin_entry, run_bus
from sim.esp import SimulatedEsp

PREFIX = "daikin_heat_pump_control/debug"


def _rx(at: int, bus: str, data: str, can_id: str | None = None) -> dict[str, Any]:
    line: dict[str, Any] = {
        "bus": bus,
        "dir": "rx",
        "time": at,
        "esp": at,
        "data": data,
    }
    if can_id:
        line["can_id"] = can_id
    return line


def test_registers_keep_payload_changes() -> None:
    """Answers of both buses; requests, repeats and other lines are left out."""
    registers = Registers()
    for line in (
        _rx(1, "uart", "40 20 06 30 00 2C 00 AA"),
        _rx(2, "uart", "40 20 06 30 00 2C 00 AA"),  # repeat
        _rx(3, "uart", "40 20 06 31 00 2C 00 AA"),
        _rx(4, "uart", "55 01 02 99"),  # protocol S
        _rx(5, "can", "D2 00 FA 06 9C 00 09", "180"),
        _rx(6, "can", "D2 00 FA 06 9C 00 0A", "180"),
        _rx(7, "can", "31 00 FA 06 9C 00 00", "10A"),  # read request
        _rx(8, "can", "30 0A 0C 01 2C 00 00", "10A"),  # write of the panel
        {"bus": "uart", "dir": "tx", "time": 9, "data": "03 40 20 9C"},
        {"bus": "uart", "dir": "event", "time": 9, "event": {"kind": "nak"}},
        _rx(10, "uart", "zz"),
        _rx(11, "uart", "40"),
        {"bus": "other", "dir": "rx", "time": 12, "data": "00 00 00"},
    ):
        registers.add_line(line)
    assert sorted(registers.history) == [
        "can.10A.0C",
        "can.180.FA069C",
        "uart.20",
        "uart.55",
    ]
    known = known_bytes({"outdoor_unit": "RRLQ006CAV3", "uart_detected_protocol": "i"})
    overview = {item["id"]: item for item in registers.overview(None, None, known)}
    uart = overview["uart.20"]
    assert uart["changes"] == 1
    assert uart["length"] == 4
    assert uart["bytes"][0] == {
        "index": 0,
        "distinct": 2,
        "min": 0x30,
        "max": 0x31,
        "changes": 1,
        "known": True,
    }
    can = overview["can.180.FA069C"]
    assert can["register"] == "FA 06 9C"
    assert can["source"] == "180"
    assert can["bytes"][1]["known"] is True  # flow rate calculation
    assert registers.raw("can.180.FA069C", None, None) == [
        [5, "00 09"],
        [6, "00 0A"],
    ]
    # the change in force at the start counts; trimmed it stays
    assert registers.raw("uart.20", 2, None) == [
        [1, "30 00 2C 00"],
        [3, "31 00 2C 00"],
    ]
    registers.trim(2)
    assert registers.raw("uart.20", None, None)[0][0] == 1
    assert registers.raw("uart.99", None, None) == []
    assert registers.overview(100, 200, {})[0]["changes"] == 0
    assert known_bytes(None)
    assert "uart.20" not in known_bytes({"outdoor_unit": "RRLQ006CAV3"})


def test_raw_thinned(monkeypatch: pytest.MonkeyPatch) -> None:
    """Many changes are thinned evenly; the last one stays."""
    monkeypatch.setattr(debug_registers, "MAX_RAW_POINTS", 10)
    registers = Registers()
    for at in range(100):
        registers.add_line(_rx(at, "uart", f"40 61 03 {at:02X} AA"))
    raw = registers.raw("uart.61", None, None)
    assert len(raw) == 11
    assert raw[-1][0] == 99


async def test_register_commands(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    hass_ws_client: WebSocketGenerator,
    tmp_path: Path,
) -> None:
    """The register tab asks the overview and the raw changes of a register."""
    entry = daikin_entry(hass, can=can_esp, options={"show_debug_panel": True})
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await run_bus(hass, freezer, 40)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": f"{PREFIX}/registers"})
    answer = await client.receive_json()
    assert answer["success"]
    registers = {item["id"]: item for item in answer["result"]["registers"]}
    # the flow temperature, known to the table
    assert registers["can.180.FAC0FC"]["bytes"][0]["known"] is True
    await client.send_json_auto_id(
        {"type": f"{PREFIX}/register/raw", "register": "can.180.FAC0FC", "span": 60000}
    )
    raw = await client.receive_json()
    assert raw["success"]
    assert raw["result"]["points"]
