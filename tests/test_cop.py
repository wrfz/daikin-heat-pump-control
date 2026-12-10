"""COP and EER: known only while the compressor runs steadily."""

from datetime import UTC, datetime, timedelta

from freezegun.api import FrozenDateTimeFactory
import pytest

from custom_components.daikin_heat_pump_control import water
from custom_components.daikin_heat_pump_control.const import DOMAIN
from custom_components.daikin_heat_pump_control.logic.cop import (
    HOLD,
    CopHold,
    Kind,
    Phase,
    Reason,
    ratio,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er

from helpers import ENTRY_ID, daikin_entry, run_bus, state_of
from sim.esp import SimulatedEsp
from sim.heat_pump import HeatPump

START = datetime(2026, 12, 1, 12, 0, tzinfo=UTC)
MODE = (0xFA, 0xC0, 0xF6)
COP = "sensor.daikin_heat_pump_cop"
COP_RAW = "sensor.daikin_heat_pump_cop_instant"
EER = "sensor.daikin_heat_pump_eer"
METER = "sensor.meter"


def _run(hold: CopHold, minute: float, **inputs: object) -> Phase:
    values = {"running": True, "mode": "heating", "defrost": False, **inputs}
    return hold.update(now=START + timedelta(minutes=minute), **values)


def test_hold_after_start_defrost_and_mode_change() -> None:
    """Unknown while the compressor stands, defrosts and 10 min after each."""
    hold = CopHold()
    assert _run(hold, 0) == Phase(None, Reason.START, START + HOLD)
    assert _run(hold, 9.9).kind is None
    assert _run(hold, 10) == Phase(Kind.HEATING)
    # a defrost, by the mode of CAN or the flag of UART
    assert _run(hold, 20, mode="defrosting") == Phase(None, Reason.DEFROST)
    assert _run(hold, 21, defrost=True) == Phase(None, Reason.DEFROST)
    assert _run(hold, 25) == Phase(None, Reason.DEFROST, START + timedelta(minutes=35))
    assert _run(hold, 35) == Phase(Kind.HEATING)
    # heating -> hot water
    assert _run(hold, 40, mode="hot_water") == Phase(
        None, Reason.MODE_CHANGE, START + timedelta(minutes=50)
    )
    assert _run(hold, 50, mode="hot_water") == Phase(Kind.HEATING)
    # compressor off, then a start
    assert _run(hold, 60, running=False) == Phase(None, Reason.COMPRESSOR_OFF)
    assert _run(hold, 61) == Phase(None, Reason.START, START + timedelta(minutes=71))
    assert _run(hold, 71, mode="cooling") == Phase(
        None, Reason.MODE_CHANGE, START + timedelta(minutes=81)
    )
    assert _run(hold, 81, mode="cooling") == Phase(Kind.COOLING)
    # standby, an unknown compressor or mode: no value
    assert _run(hold, 90, mode="standby") == Phase(None, Reason.MODE)
    assert _run(hold, 91, running=None) == Phase(None, Reason.COMPRESSOR_OFF)


@pytest.mark.parametrize(
    ("thermal", "electric", "kind", "expected"),
    [
        (6.0, 2.0, Kind.HEATING, 3.0),
        (-8.2, 2.0, Kind.COOLING, 4.1),
        (-1.0, 2.0, Kind.HEATING, None),
        (6.0, 0.0, Kind.HEATING, None),
        (6.0, 2.0, Kind.COOLING, None),
    ],
)
def test_ratio(
    thermal: float, electric: float, kind: Kind, expected: float | None
) -> None:
    """Heat (cooling power) ÷ electric power; nothing unless both are above zero."""
    assert ratio(thermal, electric, kind) == expected


async def test_cop_entities(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """The COP comes 10 min after the start and after a defrost; the EER while cooling."""
    hass.states.async_set(METER, "2000", {"unit_of_measurement": "W"})
    entry = daikin_entry(hass, can=can_esp, options={"external_electric_power": METER})
    # instant values disabled by the integration are enabled
    registry = er.async_get(hass)
    registry.async_get_or_create(
        "sensor",
        DOMAIN,
        f"{ENTRY_ID}_can_thermal_power_raw",
        config_entry=entry,
        suggested_object_id="daikin_heat_pump_thermal_power_raw",
        disabled_by=er.RegistryEntryDisabler.INTEGRATION,
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    raw_power = registry.async_get("sensor.daikin_heat_pump_thermal_power_raw")
    assert raw_power is not None
    assert raw_power.disabled_by is None

    # until every value was read once
    await run_bus(hass, freezer, 90)
    state = hass.states.get(COP)
    assert state is not None
    assert state.state == "unknown"
    assert state.attributes["reason"] == "start"
    assert "valid_at" in state.attributes
    assert hass.states.get(EER) is not None

    await run_bus(hass, freezer, 600, step=5)
    # 30 - 25 K at 1200 L/h = 6.983 kW, 2 kW electric
    assert state_of(hass, COP_RAW) == "3.49"
    cop = hass.states.get(COP)
    assert cop is not None
    assert float(cop.state) == pytest.approx(3.49, abs=0.05)
    assert "reason" not in cop.attributes
    eer = hass.states.get(EER)
    assert eer is not None
    assert eer.state == "unknown"
    assert eer.attributes["reason"] == "mode"

    # the meter follows its entity
    hass.states.async_set(METER, "1.0", {"unit_of_measurement": "kW"})
    await hass.async_block_till_done()
    assert state_of(hass, COP_RAW) == "6.98"

    heat_pump.set_can(0x180, MODE, b"\x00\x03")  # defrost
    await run_bus(hass, freezer, 35)
    state = hass.states.get(COP)
    assert state is not None
    assert state.state == "unknown"
    assert state.attributes["reason"] == "defrost"
    heat_pump.set_can(0x180, MODE, b"\x00\x01")  # heating again
    await run_bus(hass, freezer, 35)
    state = hass.states.get(COP_RAW)
    assert state is not None
    assert state.state == "unknown"
    assert state.attributes["reason"] == "defrost"
    assert "valid_at" in state.attributes


async def test_no_cop_without_electric_power(
    hass: HomeAssistant, can_esp: SimulatedEsp
) -> None:
    """Without an electric power there are no COP and EER entities."""
    entry = daikin_entry(hass, can=can_esp)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.states.get(COP) is None
    assert hass.states.get(EER) is None


async def test_cop_with_the_estimate_of_uart(
    hass: HomeAssistant, both_esp: SimulatedEsp, freezer: FrozenDateTimeFactory
) -> None:
    """Without an entity the electric power is the estimate of the outdoor unit."""
    entry = daikin_entry(
        hass,
        can=both_esp,
        uart=both_esp,
        options={"outdoor_unit": "RRLQ008CAV3", "uart_protocol": "i"},
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.runtime_data.water.electric == water.Electric()
    await run_bus(hass, freezer, 90)
    await run_bus(hass, freezer, 600, step=5)
    # 6.983 kW thermal, 1.334 kW estimated from the primary current
    assert entry.runtime_data.uart.state("inverter_power") == 1.334
    assert state_of(hass, COP_RAW) == "5.23"


@pytest.mark.parametrize(
    ("value", "unit", "expected"),
    [
        ("1500", "W", 1.5),
        ("1.5", "kW", 1.5),
        ("unknown", "W", None),
        ("1500", None, None),
        ("1500", "°C", None),
    ],
)
def test_electric_power_in_kilowatts(
    value: str, unit: str | None, expected: float | None
) -> None:
    """The power of the chosen entity in kW, nothing without a power unit."""
    assert water._kilowatts(value, unit) == expected


def test_electric_source() -> None:
    """The chosen entity, else the estimate of UART, else none."""
    assert water.electric_source("sensor.meter", None) == water.Electric("sensor.meter")
    assert water.electric_source("", ["inverter_power"]) == water.Electric()
    assert water.electric_source(None, ["tv"]) is None
    assert water.electric_needs({"cop"}, water.Electric()) == {"inverter_power"}
    assert water.electric_needs({"cop"}, water.Electric("sensor.meter")) == set()
    assert water.electric_needs({"tv_max"}, water.Electric()) == set()
