"""Tests for the UART value table, the profiles and the saturation tables."""

from dataclasses import replace
import itertools
import re

from data.saturation_1k import R32, R410A
import pytest

from custom_components.daikin_heat_pump_control import water
from custom_components.daikin_heat_pump_control.const import OUTDOOR_UNITS
from custom_components.daikin_heat_pump_control.indoor import indoor_protocol
from custom_components.daikin_heat_pump_control.uart import saturation_tables
from custom_components.daikin_heat_pump_control.uart.protocol import Protocol
from custom_components.daikin_heat_pump_control.uart.saturation import (
    AMBIENT_PRESSURE,
    Refrigerant,
    saturation_temperature,
)
from custom_components.daikin_heat_pump_control.uart.table import (
    OUTDOOR_UNIT_PROFILES,
    UART_VALUES,
    OutdoorUnit,
    PressureSide,
    Status,
    decode,
    outdoor_unit,
    unit_values,
)
from custom_components.daikin_heat_pump_control.uart_coordinator import (
    resolve_protocol,
    uart_entities,
)

from sim.indoor import (
    ERGA_FRAMES,
    HPSU_0X10_STARTUP,
    HPSU_0X21,
    HPSU_0X30_DEFROST,
    HPSU_0X60_HOT_WATER,
    HPSU_0X60_STANDBY,
    HPSU_FRAMES,
    S_FRAMES,
    le16,
    payload,
)

# Largest error of the interpolated 1 K table against the reference equations
# (R32: 0.0181 K, R410A: 0.0170 K, measured with CoolProp).
OLD_TABLE_ERROR = 0.0181
# The fine table stores 0.0001 bar: up to 0.0017 K at -65 °C.
FINE_TABLE_ERROR = 0.002

TRANSLATION_KEY = re.compile(r"^(?!.+[_-]{2})(?![_-])[a-z0-9-_]+(?<![_-])$")


def _decode_all(
    model: str | OutdoorUnit, protocol: Protocol, frames: tuple[bytes, ...]
) -> dict[str, object]:
    unit = OUTDOOR_UNIT_PROFILES[model] if isinstance(model, str) else model
    values = unit_values(unit, protocol)
    states: dict[str, object] = {}
    for frame in frames:
        register, data = (
            (frame[1], frame[3:-1])
            if protocol is Protocol.I
            else (frame[0], frame[1:-1])
        )
        for key, active in values.items():
            if active.layout.register == register and active.layout.fits(data):
                states[key] = decode(active.value, active.layout, data, unit)
    return states


def test_hpsu_frames() -> None:
    """The real frames of a Rotex HPSU are decoded."""
    states = _decode_all("RRLQ008CAV3", Protocol.I, HPSU_FRAMES)
    assert states == {
        "outdoor_inv_compressors": 1.0,
        "outdoor_std_compressors": 0.0,
        "outdoor_fans": 1.0,
        "outdoor_expansion_valves": 1.0,
        "outdoor_4_way_valves": 1.0,
        "outdoor_crankcase_heaters": 0.0,
        "outdoor_solenoid_valves": 2.0,
        "indoor_units_max": 1.0,
        "indoor_units_connected": 1.0,
        "press_eq": False,
        "defrost_operation": False,
        "startup_control": False,
        "outdoor_temp": -3.5,
        "temp_after_compr": 59.5,
        "exch_temp": -6.5,
        "heat_sink_temp": 7.0,
        "refrigerant_pressure": 19.1,
        "saturation_temp": 32.5,
        "inv_prim_current": 5.8,
        "inv_sec_current": 5.0,
        "inverter_power": 1.334,
        "inv_freq": 3480.0,
        "fan_speed": 800.0,
        "exv": 465.0,
        "4_way_valve": "heating",
        "mode_of_operating": "heating",
        "thermostat": True,
        "dhw_setpoint": 49.0,
        "supply_setpoint": 33.0,
        "flow_switch": True,
        "water_pump": True,
        "3_way_valve": "heating",
        "buh1": False,
        "buh2": False,
        "buh_bsh": False,
        "tv": 29.7,
        "tv_bh": 29.9,
        "t_liq": 29.7,
        "tr": 26.7,
        "dhw_temp": 48.0,
    }
    # 0x21 has no voltage: five payload bytes only; the profile has none.
    assert len(HPSU_0X21[3:-1]) == 5
    assert "voltage" not in unit_values(
        OUTDOOR_UNIT_PROFILES["RRLQ008CAV3"], Protocol.I
    )


def test_other_hpsu_states() -> None:
    """Hot water, standby, defrost and start-up frames."""
    states = _decode_all(
        "RRLQ008CAV3",
        Protocol.I,
        (HPSU_0X60_HOT_WATER, HPSU_0X10_STARTUP, HPSU_0X30_DEFROST),
    )
    assert states["3_way_valve"] == "hot_water"
    assert states["supply_setpoint"] == 48.0
    assert states["mode_of_operating"] == "hot_water"
    assert states["startup_control"] is True
    assert states["4_way_valve"] == "cooling"
    assert states["inv_freq"] == 44 * 60
    states = _decode_all("RRLQ008CAV3", Protocol.I, (HPSU_0X60_STANDBY,))
    assert states["water_pump"] is False
    assert states["thermostat"] is False
    assert states["flow_switch"] is False
    assert states["dhw_setpoint"] == 25.0
    assert states["mode_of_operating"] == "standby"


def test_four_way_valve_inverted() -> None:
    """RRGA08DAV3 sets the valve bit in the cooling position, the CA units in heating."""
    heating = bytes.fromhex("40 30 0D 1C 44 00 C1 00 00 00 00 00 00 00 61")
    defrost = bytes.fromhex("40 30 0D 14 13 00 F4 01 00 00 80 00 00 00 E6")
    unit = OUTDOOR_UNIT_PROFILES["RRGA08DAV3"]
    assert unit.four_way_valve_inverted
    assert _decode_all(unit, Protocol.I, (heating,))["4_way_valve"] == "heating"
    assert _decode_all(unit, Protocol.I, (defrost,))["4_way_valve"] == "cooling"
    assert unit_values(unit, Protocol.I)["4_way_valve"].status is Status.CONFIRMED
    # the other units read the bit as before
    for model in ("RRLQ008CAV3", "ERGA08DAV3"):
        assert not OUTDOOR_UNIT_PROFILES[model].four_way_valve_inverted
    cav3 = _decode_all("RRLQ008CAV3", Protocol.I, (defrost,))
    assert cav3["4_way_valve"] == "heating"
    assert (
        unit_values(OUTDOOR_UNIT_PROFILES["ERGA08DAV3"], Protocol.I)[
            "4_way_valve"
        ].status
        is Status.UNCONFIRMED
    )


def test_erga_e_frames() -> None:
    """ERGA E: flow rate in L/h; the pressure in 0x62 only with a known side."""
    states = _decode_all("ERGA06EAV3", Protocol.I, ERGA_FRAMES)
    assert "refrigerant_pressure" not in states
    with_side = replace(
        OUTDOOR_UNIT_PROFILES["ERGA06EAV3"], pressure_side=PressureSide.HIGH
    )
    pressure = _decode_all(with_side, Protocol.I, ERGA_FRAMES)
    assert pressure["refrigerant_pressure"] == 18.0
    assert pressure["saturation_temp"] == 29.5
    # 14.8 l/min
    assert states["flow_rate"] == 888.0
    assert states["circulation_pump"] is False
    assert states["temp_after_compr"] == 43.0
    assert states["t_liq"] == 29.2
    assert states["inv_freq"] == 22 * 60
    for key in ("heat_sink_temp", "4_way_valve"):
        assert key not in states


def test_s_frames() -> None:
    """S protocol values."""
    states = _decode_all("RRLQ008BAV3", Protocol.S, S_FRAMES)
    assert states == {
        "mode_of_operating": "heating",
        "tv": 29.5,
        "t_liq": 0.0,
        "tr": 26.5,
        "dhw_temp": 0.0,
        "circulation_pump": True,
        "dhw_priority": False,
    }


def test_special_conversions() -> None:
    """Target temperatures, unknown modes, fan factor."""
    unit = OUTDOOR_UNIT_PROFILES["RRLQ011CAW1"]
    values = unit_values(unit, Protocol.I)
    assert "tgt_evap_temp" not in values
    target = values["tgt_cond_temp"]
    data = payload(16, {8: (479).to_bytes(2, "little")})
    assert decode(target.value, target.layout, data, unit) == 18.7
    data = payload(16, {8: b"\x00\x80"})
    assert decode(target.value, target.layout, data, unit) == 0.0
    data = payload(16, {8: (-479 & 0xFFFF).to_bytes(2, "little")})
    assert decode(target.value, target.layout, data, unit) == -18.7
    fan = values["fan_speed"]
    assert decode(fan.value, fan.layout, payload(12, {1: b"\x51"}), unit) == 8100.0
    mode = values["mode_of_operating"]
    assert decode(mode.value, mode.layout, payload(13, {2: b"\x30"}), unit) == "unknown"
    assert decode(mode.value, mode.layout, payload(13, {2: b"\x90"}), unit) == "unknown"
    saturation = values["saturation_temp"]
    data = payload(17, {14: le16(48.0)})
    assert decode(saturation.value, saturation.layout, data, unit) is None


def test_profiles() -> None:
    """Every outdoor unit has a profile without conflicting variants."""
    assert set(OUTDOOR_UNIT_PROFILES) == set(OUTDOOR_UNITS)
    for unit in OUTDOOR_UNIT_PROFILES.values():
        for protocol in Protocol:
            unit_values(unit, protocol)
    erga = unit_values(OUTDOOR_UNIT_PROFILES["ERGA06EAV3"], Protocol.I)
    assert "refrigerant_pressure" not in erga
    assert "heat_sink_temp" not in erga
    # the currents and the equipment are the same on every recorded unit
    assert erga["inv_prim_current"].status is Status.CONFIRMED
    assert erga["outdoor_fans"].status is Status.CONFIRMED
    assert erga["voltage"].status is Status.UNCONFIRMED
    recorded = OUTDOOR_UNIT_PROFILES["ERGA08EAV3"]
    assert recorded.pressure_side is PressureSide.HIGH
    erga08 = unit_values(recorded, Protocol.I)
    assert erga08["refrigerant_pressure"].layout.register == 0x62
    assert erga08["saturation_temp"].layout.register == 0x62
    assert erga08["inv_prim_current"].status is Status.CONFIRMED
    assert erga08["inv_sec_current"].status is Status.CONFIRMED
    assert erga08["voltage"].status is Status.UNCONFIRMED
    assert erga08["outdoor_fans"].status is Status.CONFIRMED
    rrga = unit_values(OUTDOOR_UNIT_PROFILES["RRGA08DAV3"], Protocol.I)
    for key in (
        "outdoor_fans",
        "defrost_operation",
        "outdoor_temp",
        "inv_prim_current",
        "voltage",
        "inv_freq",
        "fan_speed",
        "4_way_valve",
        "flow_rate",
    ):
        assert rrga[key].status is Status.CONFIRMED, key
    assert rrga["heat_sink_temp"].status is Status.UNCONFIRMED
    assert rrga["tgt_evap_temp"].status is Status.UNCONFIRMED
    assert "tgt_cond_temp" not in rrga
    assert rrga["refrigerant_pressure"].layout.register == 0x62
    # Without a log the side of the pressure sensor is unknown: no pressure.
    for model in (
        "RRLQ004CAV3",
        "ERGA04EAV3",
        "ERGA06EAV3",
        "ERGA08EAV3H",
        "ERGA08DAV3",
        "ERLQ016CAV3",
        "RRLQ008BAV3",
    ):
        unit = OUTDOOR_UNIT_PROFILES[model]
        assert unit.pressure_side is None
        assert "refrigerant_pressure" not in unit_values(unit, Protocol.I)
    assert OUTDOOR_UNIT_PROFILES["RRLQ006CAV3"].pressure_side is PressureSide.HIGH
    assert OUTDOOR_UNIT_PROFILES["RRLQ008CAV3"].pressure_side is PressureSide.HIGH
    # fan speed factor: 10 for the 230 V units, 100 for the W1 units
    assert OUTDOOR_UNIT_PROFILES["RRGA08DAV3"].fan_factor == 10.0
    assert OUTDOOR_UNIT_PROFILES["ERGA08EAV3"].fan_factor == 10.0
    assert OUTDOOR_UNIT_PROFILES["RRLQ011CAW1"].fan_factor == 100.0
    assert OUTDOOR_UNIT_PROFILES["ERLQ016CAW1"].pressure_side is PressureSide.LOW
    assert OUTDOOR_UNIT_PROFILES["RRLQ011CAW1"].pressure_side is PressureSide.LOW
    cav3 = unit_values(OUTDOOR_UNIT_PROFILES["RRLQ006CAV3"], Protocol.I)
    assert not [value for value in cav3.values() if value.layout.register == 0x62]
    assert cav3["refrigerant_pressure"].layout.register == 0x20
    s_values = unit_values(OUTDOOR_UNIT_PROFILES["RDLQ014AA6V3"], Protocol.S)
    assert {value.layout.register for value in s_values.values()} == {
        0x53,
        0x54,
        0x55,
    }
    unknown = outdoor_unit("XYZ")
    assert unknown.model == "XYZ"
    unknown_values = unit_values(unknown, Protocol.I)
    assert {value.status for value in unknown_values.values()} == {
        Status.CONFIRMED,
        Status.UNCONFIRMED,
    }
    assert "refrigerant_pressure" not in unknown_values
    # without the unit, what is the same on every recorded unit is confirmed
    for key in ("outdoor_fans", "defrost_operation", "outdoor_temp", "inv_freq"):
        assert unknown_values[key].status is Status.CONFIRMED, key
    assert unknown_values["inv_prim_current"].status is Status.CONFIRMED
    # the fan speed depends on the factor of the unit
    assert unknown_values["fan_speed"].status is Status.UNCONFIRMED
    assert unknown_values["4_way_valve"].status is Status.UNCONFIRMED
    assert unknown_values["voltage"].status is Status.UNCONFIRMED
    assert outdoor_unit(None).model == "unknown"
    assert unknown.label == "R410A · XYZ"
    assert unknown.supply is None
    assert OUTDOOR_UNIT_PROFILES["RDLQ014AA6V3"].label == (
        "Rotex (R410A) · 14 kW · 230 V · RDLQ014AA6V3"
    )
    assert outdoor_unit("ERGA04EAV3").refrigerant is Refrigerant.R32
    assert OUTDOOR_UNIT_PROFILES["ERLQ016CAV3"].label == (
        "Daikin Altherma LT (R410A) · 16 kW · 230 V · ERLQ016CAV3"
    )


def test_entities_per_profile() -> None:
    """Confirmed values are enabled, unconfirmed ones disabled."""
    assert uart_entities(OUTDOOR_UNIT_PROFILES["RRLQ008CAV3"], None) == {}
    cav3 = uart_entities(OUTDOOR_UNIT_PROFILES["RRLQ008CAV3"], Protocol.I)
    assert cav3["tv"] is True
    assert cav3["refrigerant_pressure"] is True
    assert cav3["saturation_temp"] is True
    for key in (
        "refrigerant_high_pressure",
        "condensing_temp",
        "refrigerant_low_pressure",
        "evaporating_temp",
        "subcooling",
        "discharge_superheat",
    ):
        assert cav3[key] is True
    for key in (
        "voltage",
        "flow_rate",
        "thermal_power",
        "tgt_evap_temp",
        "tgt_cond_temp",
    ):
        assert key not in cav3
    assert "temperature_spread" not in cav3  # the water side computes it
    assert "dhw_priority" not in cav3
    erga = uart_entities(OUTDOOR_UNIT_PROFILES["ERGA06EAV3"], Protocol.I)
    assert "thermal_power" not in erga
    assert "subcooling" not in erga
    assert "refrigerant_high_pressure" not in erga
    assert erga["inv_prim_current"] is True
    unconfirmed = uart_entities(OUTDOOR_UNIT_PROFILES["RRLQ004CAV3"], Protocol.I)
    assert unconfirmed["tgt_evap_temp"] is False
    assert "refrigerant_pressure" not in unconfirmed
    s_unit = uart_entities(OUTDOOR_UNIT_PROFILES["RRLQ008BAV3"], Protocol.S)
    assert set(s_unit) == {
        "mode_of_operating",
        "tv",
        "t_liq",
        "tr",
        "dhw_temp",
        "circulation_pump",
        "dhw_priority",
    }


def test_indoor_protocol() -> None:
    """Only indoor units with logs have a protocol."""
    assert indoor_protocol("141532") == "i"
    assert indoor_protocol("EHSX16P50BB") == "i"
    assert indoor_protocol("EHSXB016P50A") == "i"
    assert indoor_protocol("141575-01") == "i"
    assert indoor_protocol("141533") == "i"
    assert indoor_protocol("141574-01") == "i"
    assert indoor_protocol("141575") is None
    assert indoor_protocol("141574") is None
    assert indoor_protocol("999999") is None
    assert indoor_protocol(None) is None


@pytest.mark.parametrize("model", ["ERLQ016CAW1", "RRLQ011CAW1"])
def test_w1_profiles(model: str) -> None:
    """W1 units: outdoor registers confirmed, low pressure sensor, no subcooling."""
    entities = uart_entities(OUTDOOR_UNIT_PROFILES[model], Protocol.I)
    for key in (
        "fan_speed",
        "inv_prim_current",
        "refrigerant_pressure",
        "saturation_temp",
        "refrigerant_low_pressure",
        "evaporating_temp",
        "refrigerant_high_pressure",
        "condensing_temp",
        "tgt_cond_temp",
        "exch_inlet_temp",
        "suction_temp",
        "outdoor_liquid_temp",
    ):
        assert entities[key] is True
    for key in (
        "voltage",
        "flow_rate",
        "tgt_evap_temp",
        "subcooling",
        "discharge_superheat",
    ):
        assert key not in entities


def test_outdoor_pipes() -> None:
    """Only the 11-16 kW units have the sensors in 0x20 bytes 2, 6 and 10."""
    unit = OUTDOOR_UNIT_PROFILES["RRLQ011CAW1"]
    values = unit_values(unit, Protocol.I)
    # A real 0x20 frame of an RRLQ011CAW1 while heating.
    data = bytes.fromhex("2F 00 0D 00 8D 01 0D 00 09 00 22 01 75 00 49 00")
    decoded = {
        key: decode(values[key].value, values[key].layout, data, unit)
        for key in ("exch_inlet_temp", "suction_temp", "outdoor_liquid_temp")
    }
    assert decoded == {
        "exch_inlet_temp": 1.3,
        "suction_temp": 1.3,
        "outdoor_liquid_temp": 29.0,
    }
    for model, other in OUTDOOR_UNIT_PROFILES.items():
        if model in ("RRLQ011CAW1", "ERLQ016CAW1"):
            continue
        for protocol in Protocol:
            assert "suction_temp" not in unit_values(other, protocol), model


@pytest.mark.parametrize(
    ("model", "power"),
    [
        ("RRLQ006CAV3", 1.61),  # 7.0 A * 230 V
        ("ERGA08EAV3", 1.61),
        ("RRLQ011CAW1", 4.85),  # 7.0 A per phase * √3 * 400 V
        ("ERLQ016CAW1", 4.85),
        ("ERLQ016CAV3", 1.61),
    ],
)
def test_inverter_power(model: str, power: float) -> None:
    """The primary current at the supply of the outdoor unit, in kW."""
    unit = OUTDOOR_UNIT_PROFILES[model]
    value = unit_values(unit, Protocol.I)["inverter_power"]
    assert value.status is Status.CONFIRMED
    data = payload(5, {0: (70).to_bytes(2, "little")})
    assert decode(value.value, value.layout, data, unit) == power
    # without a known outdoor unit the supply is unknown
    assert "inverter_power" not in unit_values(outdoor_unit(None), Protocol.I)


def test_rrga_water_and_pressure() -> None:
    """RRGA08DAV3: pressure on the high side, pump PWM signal disabled by default."""
    unit = OUTDOOR_UNIT_PROFILES["RRGA08DAV3"]
    assert unit.pressure_side is PressureSide.HIGH
    values = unit_values(unit, Protocol.I)
    # A real 0x62 frame of an RRGA08DAV3 while heating.
    data = bytes.fromhex("80 00 00 FA 00 78 00 00 01 82 00 00 31 00 00 B2 00")
    decoded = {
        key: decode(values[key].value, values[key].layout, data, unit)
        for key in ("refrigerant_pressure", "pump_pwm", "flow_rate")
    }
    assert decoded == {
        "refrigerant_pressure": 17.8,
        "pump_pwm": 49.0,
        "flow_rate": 780.0,
    }
    entities = uart_entities(unit, Protocol.I)
    for key in (
        "refrigerant_pressure",
        "saturation_temp",
        "refrigerant_high_pressure",
        "condensing_temp",
        "subcooling",
        "discharge_superheat",
    ):
        assert entities[key] is True, key
    assert entities["pump_pwm"] is False
    assert (
        uart_entities(OUTDOOR_UNIT_PROFILES["ERGA08EAV3"], Protocol.I)["pump_pwm"]
        is False
    )
    assert "pump_pwm" not in uart_entities(
        OUTDOOR_UNIT_PROFILES["RRLQ006CAV3"], Protocol.I
    )


def test_resolve_protocol() -> None:
    """A fixed option wins; the detected protocol counts only with auto."""
    assert resolve_protocol("i", "s") == (Protocol.I, False)
    assert resolve_protocol("s", None) == (Protocol.S, False)
    assert resolve_protocol("auto", "s") == (Protocol.S, True)
    assert resolve_protocol("auto", None) == (None, True)
    assert resolve_protocol(None, "x") == (None, True)
    assert resolve_protocol("auto", None, "i") == (Protocol.I, True)
    assert resolve_protocol("auto", "s", "i") == (Protocol.S, True)
    assert resolve_protocol("s", None, "i") == (Protocol.S, False)


def test_translation_keys() -> None:
    """Keys are valid translation keys."""
    for value in UART_VALUES:
        assert TRANSLATION_KEY.match(value.translation_key or value.key)
        for protocol in Protocol:
            for option in value.option_keys(protocol):
                assert TRANSLATION_KEY.match(option)


@pytest.mark.parametrize(
    ("refrigerant", "pressure", "expected"),
    [
        (Refrigerant.R410A, 18.0, 30.2),
        (Refrigerant.R32, 18.0, 29.5),
        (Refrigerant.R32, 18.5, 30.5),
        (Refrigerant.R410A, 48.0, None),
        (Refrigerant.R410A, -0.6, None),
    ],
)
def test_saturation_temperature(
    refrigerant: Refrigerant, pressure: float, expected: float | None
) -> None:
    """Check values of the saturation temperature."""
    assert saturation_temperature(refrigerant, pressure) == expected


def _interpolate(table: tuple[tuple[float, float], ...], pressure: float) -> float:
    for (t1, p1), (t2, p2) in itertools.pairwise(table):
        if pressure <= p2:
            return t1 + (pressure - p1) * (t2 - t1) / (p2 - p1)
    raise AssertionError(pressure)  # pragma: no cover


@pytest.mark.parametrize(
    ("refrigerant", "reference"),
    [(Refrigerant.R410A, R410A), (Refrigerant.R32, R32)],
)
def test_saturation_against_1k_table(
    refrigerant: Refrigerant, reference: tuple[tuple[float, float], ...]
) -> None:
    """The 0.1 K table agrees with the 1 K table within the error of the latter.

    Against the reference equations of state, the linear interpolation of the
    1 K table is off by up to 0.018 K (its points by up to 0.016 K). A 1 K
    chord of the fine table is off the fine curve by less than 0.01 K.
    """
    assert all(
        _chord_error(refrigerant, t1, t2) < 0.01
        for (t1, _), (t2, _) in itertools.pairwise(reference)
    )
    for (_, p1), (_, p2) in itertools.pairwise(reference):
        for step in range(1, 20):
            pressure = p1 + (p2 - p1) * step / 20
            new = saturation_temperature(refrigerant, pressure - AMBIENT_PRESSURE, None)
            assert new is not None
            deviation = abs(new - _interpolate(reference, pressure))
            assert deviation <= OLD_TABLE_ERROR + FINE_TABLE_ERROR


def _pressure_at(refrigerant: Refrigerant, temperature: float) -> float:
    table = (
        saturation_tables.R32
        if refrigerant is Refrigerant.R32
        else saturation_tables.R410A
    )
    index = round((temperature - saturation_tables.FIRST_TEMPERATURE) * 10)
    return table[index]


def _chord_error(refrigerant: Refrigerant, t1: float, t2: float) -> float:
    """Return how far the chord between t1 and t2 is off the fine table."""
    p1 = _pressure_at(refrigerant, t1)
    p2 = _pressure_at(refrigerant, t2)
    error = 0.0
    for step in range(1, 10):
        temperature = t1 + step / 10
        pressure = _pressure_at(refrigerant, temperature)
        chord = t1 + (pressure - p1) * (t2 - t1) / (p2 - p1)
        error = max(error, abs(chord - temperature))
    return error


def test_water_side_without_can() -> None:
    """Without CAN the water side offers what the UART inputs allow."""
    cav3 = uart_entities(OUTDOOR_UNIT_PROFILES["RRLQ008CAV3"], Protocol.I)
    values = water.defaults(False, cav3)
    assert values["temperature_spread"] is True
    assert values["temperature_spread_raw"] is True
    assert values["tv_max"] is True
    assert "thermal_power" not in values  # no flow rate over UART
    assert "system_diagnosis" not in values  # the valve positions are CAN only
    assert "cop" not in values  # no electric power
    erga = uart_entities(OUTDOOR_UNIT_PROFILES["ERGA06EAV3"], Protocol.I)
    assert water.defaults(False, erga)["thermal_power"] is True
    assert "cop" not in water.defaults(False, erga)
    # the flag of the defrost is optional: COP and EER without it
    with_power = water.defaults(False, erga, electric=True)
    assert with_power["cop"] is with_power["eer_raw"] is True
