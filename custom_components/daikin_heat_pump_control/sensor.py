"""Sensors of the Daikin Heat Pump Control integration."""

from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import datetime
from typing import Any, override

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import (
    SIGNAL_STRENGTH_DECIBELS_MILLIWATT,
    EntityCategory,
    UnitOfInformation,
    UnitOfPower,
    UnitOfPressure,
    UnitOfTemperature,
    UnitOfTime,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.typing import StateType
from homeassistant.util import dt as dt_util

from .bridge.node import BridgeNode
from .can.table import CAN_VALUES, CanValue, Platform
from .const import Bus
from .coordinator import CONTROLLER_SOFTWARE, ERROR_CODE, WRITES_TODAY, CanCoordinator
from .entity import BridgeEntity, CanEntity, UartEntity, WaterEntity, enum_or_none
from .logic import cop, defrost_stats
from .logic.errors import OK, Finding
from .runtime import DaikinConfigEntry
from .uart.table import Platform as UartPlatform
from .uart_coordinator import UartCoordinator, uart_entities
from .water import DEFROST_COUNTS, DEFROST_TIMES, LAST_DEFROST, SYSTEM_DIAGNOSIS

PARALLEL_UPDATES = 0

CAN_STATES = ["error_active", "error_passive", "bus_off", "stopped", "unknown"]


@dataclass(frozen=True, kw_only=True)
class BridgeSensorEntityDescription(SensorEntityDescription):
    """Description of a diagnostic sensor of a bridge node."""

    value_fn: Callable[[BridgeNode], StateType | datetime]
    bus: Bus | None = None


def _can(node: BridgeNode, attr: str) -> int | str | None:
    if node.info is None or node.info.can is None:
        return None
    value: int | str | None = getattr(node.info.can, attr)
    return value


def _can_state(node: BridgeNode) -> str | None:
    state = _can(node, "state")
    if state is None:
        return None
    return state if state in CAN_STATES else "unknown"


def _overflows(bus: Bus) -> Callable[[BridgeNode], int | None]:
    """Return the frames or bytes this instance missed on a bus."""

    def _value(node: BridgeNode) -> int | None:
        channel = node.channels.get(bus)
        if channel is None or not channel.available:
            return None
        return channel.overflows

    return _value


BRIDGE_SENSORS: tuple[BridgeSensorEntityDescription, ...] = (
    BridgeSensorEntityDescription(
        key="wifi_signal",
        translation_key="wifi_signal",
        device_class=SensorDeviceClass.SIGNAL_STRENGTH,
        native_unit_of_measurement=SIGNAL_STRENGTH_DECIBELS_MILLIWATT,
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda node: node.info.wifi_rssi if node.info else None,
    ),
    BridgeSensorEntityDescription(
        key="ip_address",
        translation_key="ip_address",
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda node: node.info.wifi_ip if node.info else None,
    ),
    BridgeSensorEntityDescription(
        key="ssid",
        translation_key="ssid",
        entity_category=EntityCategory.DIAGNOSTIC,
        entity_registry_enabled_default=False,
        value_fn=lambda node: node.info.wifi_ssid if node.info else None,
    ),
    BridgeSensorEntityDescription(
        key="last_restart",
        translation_key="last_restart",
        device_class=SensorDeviceClass.TIMESTAMP,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda node: node.boot_time,
    ),
    BridgeSensorEntityDescription(
        key="heap_free",
        translation_key="heap_free",
        device_class=SensorDeviceClass.DATA_SIZE,
        native_unit_of_measurement=UnitOfInformation.BYTES,
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        entity_registry_enabled_default=False,
        value_fn=lambda node: node.info.heap_free if node.info else None,
    ),
    BridgeSensorEntityDescription(
        key="heap_max_block",
        translation_key="heap_max_block",
        device_class=SensorDeviceClass.DATA_SIZE,
        native_unit_of_measurement=UnitOfInformation.BYTES,
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        entity_registry_enabled_default=False,
        value_fn=lambda node: node.info.heap_max_block if node.info else None,
    ),
    BridgeSensorEntityDescription(
        key="reset_reason",
        translation_key="reset_reason",
        entity_category=EntityCategory.DIAGNOSTIC,
        entity_registry_enabled_default=False,
        value_fn=lambda node: node.info.reset_reason if node.info else None,
    ),
    BridgeSensorEntityDescription(
        key="bridge_version",
        translation_key="bridge_version",
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda node: node.info.bridge_version if node.info else None,
    ),
    BridgeSensorEntityDescription(
        key="esphome_version",
        translation_key="esphome_version",
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda node: node.info.esphome_version if node.info else None,
    ),
    BridgeSensorEntityDescription(
        key="can_overflows",
        translation_key="can_overflows",
        state_class=SensorStateClass.TOTAL_INCREASING,
        entity_category=EntityCategory.DIAGNOSTIC,
        bus=Bus.CAN,
        value_fn=_overflows(Bus.CAN),
    ),
    BridgeSensorEntityDescription(
        key="can_bus_state",
        translation_key="can_bus_state",
        device_class=SensorDeviceClass.ENUM,
        options=CAN_STATES,
        entity_category=EntityCategory.DIAGNOSTIC,
        bus=Bus.CAN,
        value_fn=_can_state,
    ),
    BridgeSensorEntityDescription(
        key="can_tx_errors",
        translation_key="can_tx_errors",
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        bus=Bus.CAN,
        value_fn=lambda node: _can(node, "tx_errors"),
    ),
    BridgeSensorEntityDescription(
        key="can_rx_errors",
        translation_key="can_rx_errors",
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        bus=Bus.CAN,
        value_fn=lambda node: _can(node, "rx_errors"),
    ),
    BridgeSensorEntityDescription(
        key="can_arbitration_lost",
        translation_key="can_arbitration_lost",
        state_class=SensorStateClass.TOTAL_INCREASING,
        entity_category=EntityCategory.DIAGNOSTIC,
        entity_registry_enabled_default=False,
        bus=Bus.CAN,
        value_fn=lambda node: _can(node, "arbitration_lost"),
    ),
    BridgeSensorEntityDescription(
        key="can_bus_errors",
        translation_key="can_bus_errors",
        state_class=SensorStateClass.TOTAL_INCREASING,
        entity_category=EntityCategory.DIAGNOSTIC,
        entity_registry_enabled_default=False,
        bus=Bus.CAN,
        value_fn=lambda node: _can(node, "bus_errors"),
    ),
    BridgeSensorEntityDescription(
        key="can_tx_failed",
        translation_key="can_tx_failed",
        state_class=SensorStateClass.TOTAL_INCREASING,
        entity_category=EntityCategory.DIAGNOSTIC,
        entity_registry_enabled_default=False,
        bus=Bus.CAN,
        value_fn=lambda node: _can(node, "tx_failed"),
    ),
    BridgeSensorEntityDescription(
        key="can_rx_missed",
        translation_key="can_rx_missed",
        state_class=SensorStateClass.TOTAL_INCREASING,
        entity_category=EntityCategory.DIAGNOSTIC,
        entity_registry_enabled_default=False,
        bus=Bus.CAN,
        value_fn=lambda node: _can(node, "rx_missed"),
    ),
    BridgeSensorEntityDescription(
        key="can_rx_overrun",
        translation_key="can_rx_overrun",
        state_class=SensorStateClass.TOTAL_INCREASING,
        entity_category=EntityCategory.DIAGNOSTIC,
        entity_registry_enabled_default=False,
        bus=Bus.CAN,
        value_fn=lambda node: _can(node, "rx_overrun"),
    ),
    BridgeSensorEntityDescription(
        key="can_bus_off",
        translation_key="can_bus_off",
        state_class=SensorStateClass.TOTAL_INCREASING,
        entity_category=EntityCategory.DIAGNOSTIC,
        bus=Bus.CAN,
        value_fn=lambda node: _can(node, "bus_off"),
    ),
    BridgeSensorEntityDescription(
        key="uart_overflows",
        translation_key="uart_overflows",
        state_class=SensorStateClass.TOTAL_INCREASING,
        entity_category=EntityCategory.DIAGNOSTIC,
        bus=Bus.UART,
        value_fn=_overflows(Bus.UART),
    ),
)


def _can_description(value: CanValue) -> SensorEntityDescription:
    enum = value.platform is Platform.ENUM
    return SensorEntityDescription(
        key=value.key,
        translation_key=value.key,
        device_class=SensorDeviceClass.ENUM
        if enum
        else enum_or_none(SensorDeviceClass, value.device_class),
        options=value.option_keys if enum else None,
        native_unit_of_measurement=value.unit,
        state_class=enum_or_none(SensorStateClass, value.state_class),
        suggested_display_precision=value.precision,
        entity_category=enum_or_none(EntityCategory, value.category),
        entity_registry_enabled_default=value.enabled_default,
    )


def _delta(key: str) -> SensorEntityDescription:
    return SensorEntityDescription(
        key=key,
        translation_key=key,
        device_class=SensorDeviceClass.TEMPERATURE_DELTA,
        native_unit_of_measurement=UnitOfTemperature.KELVIN,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
    )


def _power(key: str) -> SensorEntityDescription:
    return SensorEntityDescription(
        key=key,
        translation_key=key,
        device_class=SensorDeviceClass.POWER,
        native_unit_of_measurement=UnitOfPower.KILO_WATT,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=2,
    )


def _ratio(key: str) -> SensorEntityDescription:
    """COP or EER: thermal ÷ electric power, without a unit."""
    return SensorEntityDescription(
        key=key,
        translation_key=key,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
    )


def _defrost_count(key: str, total: bool) -> SensorEntityDescription:
    """Number of defrosts; the total feeds the statistics."""
    return SensorEntityDescription(
        key=key,
        translation_key=key,
        state_class=SensorStateClass.TOTAL_INCREASING if total else None,
    )


def _defrost_time(key: str, total: bool) -> SensorEntityDescription:
    """Duration of the defrosts in minutes."""
    return SensorEntityDescription(
        key=key,
        translation_key=key,
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.MINUTES,
        state_class=SensorStateClass.TOTAL_INCREASING if total else None,
        suggested_display_precision=0,
    )


def _role_pressure(key: str) -> SensorEntityDescription:
    return SensorEntityDescription(
        key=key,
        translation_key=key,
        device_class=SensorDeviceClass.PRESSURE,
        native_unit_of_measurement=UnitOfPressure.BAR,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
    )


def _role_temperature(key: str) -> SensorEntityDescription:
    return SensorEntityDescription(
        key=key,
        translation_key=key,
        device_class=SensorDeviceClass.TEMPERATURE,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
    )


# Values of the water side (device "Daikin Heat Pump").
WATER_SENSORS: dict[str, SensorEntityDescription] = {
    description.key: description
    for description in (
        SensorEntityDescription(
            key=SYSTEM_DIAGNOSIS,
            translation_key=SYSTEM_DIAGNOSIS,
            device_class=SensorDeviceClass.ENUM,
            options=[OK, *(str(finding) for finding in Finding)],
            entity_category=EntityCategory.DIAGNOSTIC,
        ),
        _power("thermal_power"),
        _power("thermal_power_raw"),
        *(_ratio(key) for key in cop.KEYS),
        *(
            _defrost_count(key, period == defrost_stats.TOTAL)
            for period, key in DEFROST_COUNTS.items()
        ),
        *(
            _defrost_time(key, period == defrost_stats.TOTAL)
            for period, key in DEFROST_TIMES.items()
        ),
        SensorEntityDescription(
            key=LAST_DEFROST,
            translation_key=LAST_DEFROST,
            device_class=SensorDeviceClass.TIMESTAMP,
        ),
        _delta("temperature_spread"),
        _delta("temperature_spread_raw"),
        _delta("tv_tvbh_delta"),
        _delta("tvbh_tr_delta"),
        _delta("vorlauf_soll_tv_delta"),
        SensorEntityDescription(
            key="tv_max",
            translation_key="tv_max",
            device_class=SensorDeviceClass.TEMPERATURE,
            native_unit_of_measurement=UnitOfTemperature.CELSIUS,
            state_class=SensorStateClass.MEASUREMENT,
            suggested_display_precision=1,
        ),
    )
}

COMPUTED_SENSORS: tuple[SensorEntityDescription, ...] = (
    SensorEntityDescription(
        key="system_time",
        translation_key="system_time",
        device_class=SensorDeviceClass.TIMESTAMP,
        entity_category=EntityCategory.DIAGNOSTIC,
        entity_registry_enabled_default=False,
    ),
    SensorEntityDescription(
        key=CONTROLLER_SOFTWARE,
        translation_key=CONTROLLER_SOFTWARE,
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
)

WRITES_TODAY_SENSOR = SensorEntityDescription(
    key=WRITES_TODAY,
    translation_key=WRITES_TODAY,
    state_class=SensorStateClass.TOTAL,
    entity_category=EntityCategory.DIAGNOSTIC,
)

UART_COMPUTED_SENSORS: dict[str, SensorEntityDescription] = {
    description.key: description
    for description in (
        _delta("subcooling"),
        _delta("discharge_superheat"),
        _role_pressure("refrigerant_high_pressure"),
        _role_temperature("condensing_temp"),
        _role_pressure("refrigerant_low_pressure"),
        _role_temperature("evaporating_temp"),
    )
}

CAN_SENSORS: tuple[SensorEntityDescription, ...] = (
    *(
        _can_description(value)
        for value in CAN_VALUES
        if value.platform in (Platform.SENSOR, Platform.ENUM)
    ),
    *COMPUTED_SENSORS,
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: DaikinConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up the sensors."""
    entities: list[SensorEntity] = [
        BridgeSensor(node, description)
        for node in entry.runtime_data.nodes.values()
        for description in BRIDGE_SENSORS
        if description.bus is None or description.bus in node.assigned_buses
    ]
    display = entry.runtime_data.water_display
    hidden = display.disabled_by_default() if display is not None else {}
    if (coordinator := entry.runtime_data.can) is not None:
        can_hidden = hidden.get(Bus.CAN, set())
        entities.extend(
            _can_sensor(
                coordinator,
                replace(description, entity_registry_enabled_default=False)
                if description.key in can_hidden
                else description,
            )
            for description in CAN_SENSORS
            if description.key not in coordinator.omitted
        )
        entities.append(WritesTodaySensor(coordinator, WRITES_TODAY_SENSOR))
    if (uart := entry.runtime_data.uart) is not None:
        entities.extend(
            UartSensor(uart, description)
            for description in uart_sensors(uart, hidden.get(Bus.UART, set()))
        )
    if (water := entry.runtime_data.water) is not None:
        entities.extend(WaterSensor(water, WATER_SENSORS[key]) for key in water.offered)
    async_add_entities(entities)


def uart_sensors(
    coordinator: UartCoordinator, hidden: set[str] | frozenset[str] = frozenset()
) -> list[SensorEntityDescription]:
    """Return the sensors the outdoor unit offers in the protocol in use.

    `hidden` are the measurements disabled by default on UART.
    """
    protocol = coordinator.protocol
    descriptions: list[SensorEntityDescription] = []
    for key, default in uart_entities(
        coordinator.unit, protocol, coordinator.omitted
    ).items():
        enabled = default and key not in hidden
        if key in UART_COMPUTED_SENSORS:
            descriptions.append(
                replace(
                    UART_COMPUTED_SENSORS[key], entity_registry_enabled_default=enabled
                )
            )
            continue
        value = coordinator.values[key].value
        if value.platform is UartPlatform.BINARY_SENSOR:
            continue
        enum = value.platform is UartPlatform.ENUM
        assert protocol is not None
        descriptions.append(
            SensorEntityDescription(
                key=key,
                translation_key=value.translation_key or key,
                device_class=SensorDeviceClass.ENUM
                if enum
                else enum_or_none(SensorDeviceClass, value.device_class),
                options=value.option_keys(protocol) if enum else None,
                native_unit_of_measurement=value.unit,
                state_class=enum_or_none(SensorStateClass, value.state_class),
                suggested_display_precision=value.precision,
                entity_category=enum_or_none(EntityCategory, value.category),
                entity_registry_enabled_default=enabled,
            )
        )
    return descriptions


def _can_sensor(
    coordinator: CanCoordinator, description: SensorEntityDescription
) -> SensorEntity:
    if description.key == ERROR_CODE:
        return CanErrorCodeSensor(coordinator, description)
    if description.key == CONTROLLER_SOFTWARE:
        return CanSoftwareSensor(coordinator, description)
    return CanSensor(coordinator, description)


class CanSensor(CanEntity, SensorEntity):
    """Sensor of a value of the RoCon controller."""

    @property
    @override
    def native_value(self) -> StateType | datetime:
        """Return the value."""
        return self.can_state


class CanErrorCodeSensor(CanSensor):
    """Error code of the controller with the code as the controller sends it."""

    @property
    @override
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return the numeric code."""
        return {"code": self.coordinator.raw(ERROR_CODE)}


class CanSoftwareSensor(CanSensor):
    """Software version of the controller with its parts."""

    @property
    @override
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return number, revision, index letter and the value of unknown meaning."""

        def number(key: str) -> int | None:
            state = self.coordinator.state(key)
            if isinstance(state, bool) or not isinstance(state, float | int):
                return None
            return int(state)

        index = self.coordinator.state("software_index")
        return {
            "number": number("software_number"),
            "revision": number("software_revision"),
            "index": index if isinstance(index, str) else None,
            "c0b4": number("software_c0b4"),
        }


class WritesTodaySensor(CanEntity, SensorEntity):
    """Number of writes to the heat pump on the current day."""

    @property
    @override
    def native_value(self) -> int:
        """Return the number of writes."""
        return self.coordinator.storage.writes_today()

    @property
    @override
    def extra_state_attributes(self) -> dict[str, int]:
        """Return the writes per value."""
        return self.coordinator.storage.writes_by_key()

    @property
    @override
    def last_reset(self) -> datetime:
        """Return the start of the current day."""
        return dt_util.start_of_local_day()


class UartSensor(UartEntity, SensorEntity):
    """Sensor of a value of the indoor unit."""

    @property
    @override
    def native_value(self) -> StateType:
        """Return the value."""
        state = self.uart_state
        return None if isinstance(state, bool) else state


class WaterSensor(WaterEntity, SensorEntity):
    """Value of the water side, from the buses chosen for Tv and Tr."""

    @property
    @override
    def native_value(self) -> StateType | datetime:
        """Return the value."""
        state = self.water.state(self.entity_description.key)
        return state if isinstance(state, float | int | str | datetime) else None

    @property
    @override
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return the buses the value takes Tv and Tr from."""
        return self.water.attributes(self.entity_description.key)


class BridgeSensor(BridgeEntity, SensorEntity):
    """Diagnostic sensor of a bridge node."""

    entity_description: BridgeSensorEntityDescription

    @property
    @override
    def native_value(self) -> StateType | datetime:
        """Return the value."""
        return self.entity_description.value_fn(self.node)
