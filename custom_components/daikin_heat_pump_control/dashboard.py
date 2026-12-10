"""Values shown by the dashboard (panel and card) and their entities."""

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, Final

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er

from .const import (
    CONF_EXTERNAL_PREFIX,
    CONF_INFO_ROWS,
    CONF_SHOW_COP,
    CONF_SMOOTHING,
    DEFAULT_SMOOTHING,
    DOMAIN,
    SMOOTHING_OPTIONS,
    Bus,
)
from .entity import bus_unique_id
from .water import TR, TV, TVBH, WaterDisplay


@dataclass(frozen=True, slots=True, kw_only=True)
class BusValue:
    """A dashboard value read from the buses; CAN is preferred over UART."""

    id: str
    can: str | None = None
    uart: str | None = None
    # UART is preferred over CAN.
    uart_first: bool = False
    # A second line of the value `second_to`: the UART reading, shown only
    # while `second_to` comes from CAN, so that a value is never shown twice.
    second_to: str | None = None
    # Value shown instead while neither bus has this one.
    fallback: str | None = None


@dataclass(frozen=True, slots=True, kw_only=True)
class ExternalValue:
    """A dashboard value taken from an entity chosen in the options."""

    id: str
    domains: tuple[str, ...] = (Platform.SENSOR,)
    device_class: str | None = None


BUS_VALUES: Final[tuple[BusValue, ...]] = (
    # CAN reads the outside sensor of the controller, UART the air sensor of
    # the outdoor unit: two sensors at different places.
    BusValue(id="temperature_outside", can="temperature_outside", uart="outdoor_temp"),
    BusValue(id="ta2", can="ta2"),
    BusValue(id="tv", can="tv", uart="tv"),
    BusValue(id="tr", can="tr", uart="tr"),
    BusValue(id="tvbh", can="tvbh", uart="tv_bh"),
    BusValue(id="tv_uart", uart="tv", second_to="tv"),
    BusValue(id="tr_uart", uart="tr", second_to="tr"),
    BusValue(id="tvbh_uart", uart="tv_bh", second_to="tvbh"),
    BusValue(
        id="target_supply_temperature",
        can="target_supply_temperature",
        uart="supply_setpoint",
    ),
    BusValue(
        id="temperature_spread", can="temperature_spread", uart="temperature_spread"
    ),
    BusValue(id="thermal_power", can="thermal_power", uart="thermal_power"),
    # instant values of the smoothed ones and the ratios of the powers
    BusValue(
        id="temperature_spread_raw",
        can="temperature_spread_raw",
        uart="temperature_spread_raw",
    ),
    BusValue(id="thermal_power_raw", can="thermal_power_raw", uart="thermal_power_raw"),
    BusValue(id="cop", can="cop", uart="cop"),
    BusValue(id="cop_raw", can="cop_raw", uart="cop_raw"),
    BusValue(id="eer", can="eer", uart="eer"),
    BusValue(id="eer_raw", can="eer_raw", uart="eer_raw"),
    # box "Defrost" at the outdoor unit
    BusValue(
        id="defrost_count_today", can="defrost_count_today", uart="defrost_count_today"
    ),
    BusValue(
        id="defrost_count_season",
        can="defrost_count_season",
        uart="defrost_count_season",
    ),
    # An electric power chosen in the options wins over the estimate.
    BusValue(id="electric_power", uart="inverter_power"),
    BusValue(id="flow_rate", can="flow_rate", uart="flow_rate"),
    # Without the pump speed (some indoor units) the box shows whether it runs.
    BusValue(
        id="circulation_pump",
        can="circulation_pump",
        uart="circulation_pump",
        fallback="pump_running",
    ),
    BusValue(id="pump_running", can="status_kesselpumpe", uart="water_pump"),
    # The speed of the outdoor unit (> 0 = running) is preferred: the status of
    # the controller does not follow the compressor on every indoor unit.
    BusValue(
        id="compressor_running",
        can="status_kompressor",
        uart="inv_freq",
        uart_first=True,
    ),
    BusValue(id="water_pressure", can="water_pressure"),
    BusValue(id="hot_water_temperature", can="tdhw1", uart="dhw_temp"),
    BusValue(
        id="hot_water_setpoint",
        can="target_hot_water_temperature_1",
        uart="dhw_setpoint",
    ),
    # An entity chosen in the options wins over the value of the controller.
    BusValue(id="backup_heater_power", can="backup_heater_power"),
    BusValue(id="dhw_mixer_position", can="dhw_mixer_position"),
    BusValue(id="bypass_valve", can="bypass_valve"),
    BusValue(id="error_code", can="error_code"),
    BusValue(id="system_diagnosis", can="system_diagnosis"),
    BusValue(id="room_thermostat", can="room_therm"),
    BusValue(id="dhw_run", can="dhw_run"),
    BusValue(id="operating_mode", can="operating_mode"),
    BusValue(id="mode_of_operating", can="mode_of_operating", uart="mode_of_operating"),
    BusValue(id="liquid_temperature", can="tliq", uart="t_liq"),
    BusValue(id="expansion_valve", uart="exv"),
    BusValue(id="four_way_valve", uart="4_way_valve"),
    BusValue(id="pressure_equalization", uart="press_eq"),
    BusValue(id="evaporator_temperature", uart="exch_temp"),
    BusValue(id="hot_gas_temperature", uart="temp_after_compr"),
    BusValue(id="discharge_superheat", uart="discharge_superheat"),
    BusValue(id="subcooling", uart="subcooling"),
    # Pressure and saturation per side of the refrigerant circuit; unknown while
    # the side of the pressure sensor does not apply.
    BusValue(id="condensing_temperature", uart="condensing_temp"),
    BusValue(id="refrigerant_high_pressure", uart="refrigerant_high_pressure"),
    BusValue(id="evaporating_temperature", uart="evaporating_temp"),
    BusValue(id="refrigerant_low_pressure", uart="refrigerant_low_pressure"),
    BusValue(id="fan_speed", uart="fan_speed"),
    BusValue(id="outdoor_fans", uart="outdoor_fans"),
    BusValue(id="compressor_speed", uart="inv_freq"),
)

EXTERNAL_VALUES: Final[tuple[ExternalValue, ...]] = (
    ExternalValue(id="electric_power", device_class="power"),
    # A thermostat gives its current or target temperature (attributes).
    ExternalValue(
        id="room_temperature",
        domains=(Platform.SENSOR, Platform.CLIMATE),
        device_class="temperature",
    ),
    ExternalValue(
        id="room_setpoint",
        domains=("input_number", Platform.NUMBER, Platform.SENSOR, Platform.CLIMATE),
    ),
    ExternalValue(id="hot_gas_condenser", device_class="temperature"),
    ExternalValue(id="backup_heater_power", device_class="power"),
)

# Values the info box can show, in their default order.
INFO_VALUES: Final[tuple[str, ...]] = (
    "error_code",
    "system_diagnosis",
    "operating_mode",
    "mode_of_operating",
    "room_thermostat",
    "thermal_power",
    "electric_power",
    "room_temperature",
    "room_setpoint",
)

# The row of the COP (EER while cooling) in the info box, after the powers.
COP: Final = "cop"
POWER_ROWS: Final = ("thermal_power", "electric_power")

VALUE_IDS: Final[frozenset[str]] = frozenset(
    [value.id for value in BUS_VALUES] + [value.id for value in EXTERNAL_VALUES] + [COP]
)


def external_option(value: ExternalValue) -> str:
    """Return the option key holding the entity of an external value."""
    return f"{CONF_EXTERNAL_PREFIX}{value.id}"


def info_rows(options: Mapping[str, Any]) -> list[str]:
    """Return the rows of the info box in their order."""
    rows = options.get(CONF_INFO_ROWS)
    if not isinstance(rows, list):
        return list(INFO_VALUES)
    return [row for row in dict.fromkeys(rows) if row in INFO_VALUES]


def shown_info_rows(options: Mapping[str, Any]) -> list[str]:
    """Return the rows of the info box with the COP after the powers, if shown."""
    rows = info_rows(options)
    if not options.get(CONF_SHOW_COP, True):
        return rows
    powers = [index for index, row in enumerate(rows) if row in POWER_ROWS]
    at = powers[-1] + 1 if powers else len(rows)
    return [*rows[:at], COP, *rows[at:]]


def smoothing(options: Mapping[str, Any]) -> str:
    """Return which values of spread, thermal power, COP and EER are shown."""
    value = options.get(CONF_SMOOTHING)
    return value if value in SMOOTHING_OPTIONS else DEFAULT_SMOOTHING


def info_rows_with(rows: list[Any], row: str, after: str) -> list[Any]:
    """Return stored info rows with a new row after `after` (else at the top)."""
    if row in rows:
        return list(rows)
    at = rows.index(after) + 1 if after in rows else 0
    return [*rows[:at], row, *rows[at:]]


def _bus_entities(hass: HomeAssistant, entry: ConfigEntry, bus: Bus) -> dict[str, str]:
    """Return the enabled entities of a bus by key."""
    prefix = bus_unique_id(entry, bus, "")
    return {
        entity.unique_id.removeprefix(prefix): entity.entity_id
        for entity in er.async_entries_for_config_entry(
            er.async_get(hass), entry.entry_id
        )
        if entity.unique_id.startswith(prefix)
        and entity.disabled_by is None
        and entity.platform == DOMAIN
    }


# Measurements with a source (flow and return options): value id -> id of the
# second row and name of the measurement.
SOURCED_VALUES: Final[dict[str, tuple[str, str]]] = {
    "tv": ("tv_uart", TV),
    "tr": ("tr_uart", TR),
    "tvbh": ("tvbh_uart", TVBH),
}


def _sourced_values(
    entities: dict[str, str],
    display: WaterDisplay,
    buses: Mapping[Bus, Mapping[str, str]],
) -> None:
    """Show Tv, Tr and TvBH from their source, the other bus in the second row.

    The second row only while the other bus is shown; nothing while the
    entity of a row is disabled.
    """
    for value_id, (second_id, name) in SOURCED_VALUES.items():
        source = display.sources.of(name)
        assert source is not None
        other = Bus.UART if source is Bus.CAN else Bus.CAN
        entities.pop(value_id, None)
        entities.pop(second_id, None)
        if (
            entity_id := buses[source].get(display.entity_key(name, source))
        ) is not None:
            entities[value_id] = entity_id
        if (
            display.show_other.get(name, True)
            and (entity_id := buses[other].get(display.entity_key(name, other)))
            is not None
        ):
            entities[second_id] = entity_id


def row_buses(entry: ConfigEntry) -> dict[str, str]:
    """Return the bus of each row of Tv, Tr and TvBH: source and other bus.

    The dashboard names it next to the value; empty without both buses.
    """
    runtime = getattr(entry, "runtime_data", None)
    display = getattr(runtime, "water_display", None)
    if (
        display is None
        or getattr(runtime, "can", None) is None
        or getattr(runtime, "uart", None) is None
    ):
        return {}
    buses: dict[str, str] = {}
    for value_id, (second_id, name) in SOURCED_VALUES.items():
        source = display.sources.of(name)
        assert source is not None
        buses[value_id] = source.value
        buses[second_id] = (Bus.UART if source is Bus.CAN else Bus.CAN).value
    return buses


def dashboard_entities(hass: HomeAssistant, entry: ConfigEntry) -> dict[str, str]:
    """Return the entity of every dashboard value that has one."""
    can = _bus_entities(hass, entry, Bus.CAN)
    uart = _bus_entities(hass, entry, Bus.UART)
    entities: dict[str, str] = {}
    from_can: set[str] = set()
    for value in BUS_VALUES:
        if value.second_to is not None:
            if value.second_to in from_can and value.uart in uart:
                entities[value.id] = uart[value.uart]
        elif value.uart_first and value.uart is not None and value.uart in uart:
            entities[value.id] = uart[value.uart]
        elif value.can is not None and value.can in can:
            entities[value.id] = can[value.can]
            from_can.add(value.id)
        elif value.uart is not None and value.uart in uart:
            entities[value.id] = uart[value.uart]
    for value in BUS_VALUES:
        if (
            value.fallback is not None
            and value.id not in entities
            and value.fallback in entities
        ):
            entities[value.id] = entities[value.fallback]
    display = getattr(getattr(entry, "runtime_data", None), "water_display", None)
    if display is not None and can and uart:
        _sourced_values(entities, display, {Bus.CAN: can, Bus.UART: uart})
    for external in EXTERNAL_VALUES:
        entity_id = entry.options.get(external_option(external))
        if isinstance(entity_id, str) and entity_id:
            entities[external.id] = entity_id
    return entities
