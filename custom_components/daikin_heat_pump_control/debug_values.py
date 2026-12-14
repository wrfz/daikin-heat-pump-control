"""Values the integration offers for a device, for the value lists of the debugger.

The lists of the charts tab show the values of the data store; the values the
integration offers for the device of the store but without data show greyed.
The device comes from the head of the store (this installation for live data,
the head of a loaded file otherwise): buses, indoor unit, outdoor unit and
UART protocol. Extra registers of a recording are no entities and are left
out.
"""

from collections.abc import Callable, Mapping
from typing import Any, Final

from . import water
from .can.table import CAN_VALUES, CAN_VALUES_BY_KEY, Group, Platform
from .const import Bus
from .dashboard import BUS_VALUES
from .debug import entity_name_key
from .indoor import indoor_omitted
from .uart.table import (
    UART_VALUES,
    Feature,
    Platform as UartPlatform,
    outdoor_unit,
    unit_values,
)
from .uart_coordinator import resolve_protocol, uart_entities

# Groups of the value list of the charts tab.
GROUP_DASHBOARD: Final = "dashboard"
GROUP_MEASUREMENT: Final = "measurement"
GROUP_SETTING: Final = "setting"
GROUP_EQUIPMENT: Final = "equipment"
# State of the integration (state lines, debug_state.py).
GROUP_INTEGRATION: Final = "integration"

# Dashboard values that are no history worth a chart: a button and a count.
_NOT_FREQUENT: Final = frozenset({"dhw_run", "outdoor_fans"})
_DASHBOARD_KEYS: Final = frozenset(
    (bus, key)
    for value in BUS_VALUES
    if value.id not in _NOT_FREQUENT
    for bus, key in ((Bus.CAN, value.can), (Bus.UART, value.uart))
    if key is not None
)


# Equipment of the outdoor unit: counts, not the parts themselves.
_EQUIPMENT_KEYS: Final = frozenset(
    value.key
    for value in UART_VALUES
    if any(
        layout is not None and layout.feature is Feature.EQUIPMENT
        for layout in (value.i, value.s)
    )
)


def value_group(bus: str, key: str) -> str:
    """Return the group of a value in the list of the charts tab."""
    if bus == Bus.UART and key in _EQUIPMENT_KEYS:
        return GROUP_EQUIPMENT
    if (bus, key) in _DASHBOARD_KEYS:
        return GROUP_DASHBOARD
    if (
        bus == Bus.CAN
        and (value := CAN_VALUES_BY_KEY.get(key)) is not None
        and value.group is Group.SETTING
    ):
        return GROUP_SETTING
    return GROUP_MEASUREMENT


# Bus and key of a value -> whether its entity is disabled.
type DisabledLookup = Callable[[Bus, str], bool]


def _buses(head: Mapping[str, Any]) -> set[Bus]:
    buses: set[Bus] = set()
    for bridge in head.get("bridges") or ():
        for bus in bridge.get("buses") or ():
            if bus in (Bus.CAN.value, Bus.UART.value):
                buses.add(Bus(bus))
    return buses


def _entry(bus: Bus, key: str, name: str, disabled: bool) -> dict[str, Any]:
    return {
        "id": f"{bus}.{key}",
        "bus": bus.value,
        "key": key,
        "name": name,
        "group": value_group(bus, key),
        "disabled": disabled,
    }


def supported_values(
    head: Mapping[str, Any] | None,
    disabled: DisabledLookup | None = None,
) -> list[dict[str, Any]]:
    """Return the values the integration offers for the device of a head.

    Without a head (an old file) there are none. `disabled` tells whether the
    entity of a value is disabled (live data only).
    """
    if not head:
        return []
    is_disabled = disabled or (lambda _bus, _key: False)
    buses = _buses(head)
    indoor = head.get("indoor_unit")
    omitted = indoor_omitted(indoor)
    values: list[dict[str, Any]] = []
    can = Bus.CAN in buses
    if can:
        for value in CAN_VALUES:
            if value.platform is Platform.INTERNAL or value.key in omitted:
                continue
            can_platform = (
                "sensor" if value.platform is Platform.ENUM else str(value.platform)
            )
            values.append(
                _entry(
                    Bus.CAN,
                    value.key,
                    entity_name_key(can_platform, value.key),
                    is_disabled(Bus.CAN, value.key),
                )
            )
    uart_keys: dict[str, bool] = {}
    if Bus.UART in buses:
        protocol, _ = resolve_protocol(
            head.get("uart_protocol"),
            head.get("uart_detected_protocol"),
            head.get("indoor_unit_protocol"),
        )
        unit = outdoor_unit(head.get("outdoor_unit"))
        uart_keys = uart_entities(unit, protocol, omitted)
        table = unit_values(unit, protocol) if protocol is not None else {}
        for key in uart_keys:
            if (active := table.get(key)) is not None:
                uart_value = active.value
                uart_platform = (
                    "sensor"
                    if uart_value.platform is UartPlatform.ENUM
                    else uart_value.platform.value
                )
                name = entity_name_key(uart_platform, uart_value.translation_key or key)
            else:
                name = entity_name_key("sensor", key)
            values.append(_entry(Bus.UART, key, name, is_disabled(Bus.UART, key)))
    if can or uart_keys:
        bus = Bus.CAN if can else Bus.UART
        values.extend(
            _entry(bus, key, entity_name_key("sensor", key), is_disabled(bus, key))
            for key in water.defaults(
                can, uart_keys, electric=head.get("electric_power") is True
            )
        )
    return values
