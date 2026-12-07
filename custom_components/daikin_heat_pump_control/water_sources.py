"""Repair issue when the entity of a flow or return source is disabled.

The values of the water side are computed from the source of Tv, Tr and TvBH
(options "flow and return"). When the user disables the entity of a source in
Home Assistant, the integration goes on computing with it and asks in a
repair issue to choose the other bus or to enable the entity again; it does
not switch the source by itself.
"""

from typing import Final

from homeassistant.const import Platform
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers import entity_registry as er, issue_registry as ir

from .const import DOMAIN, Bus
from .entity import bus_unique_id
from .runtime import DaikinConfigEntry
from .water import SOURCED, WaterDisplay

ISSUE_SOURCE_DISABLED: Final = "source_disabled"

# Names of the measurements in the issue texts.
LABELS: Final = {"tv": "TV", "tr": "TR", "tvbh": "TVBH"}


def source_issue_id(entry: DaikinConfigEntry, name: str) -> str:
    """Return the id of the issue of a measurement."""
    return f"{ISSUE_SOURCE_DISABLED}_{entry.entry_id}_{name}"


def source_entity_id(
    hass: HomeAssistant, entry: DaikinConfigEntry, display: WaterDisplay, name: str
) -> str | None:
    """Return the entity id of the source of a measurement, None if not registered."""
    bus = display.sources.of(name)
    assert bus is not None
    unique_id = bus_unique_id(entry, bus, display.entity_key(name, bus))
    return er.async_get(hass).async_get_entity_id(Platform.SENSOR, DOMAIN, unique_id)


@callback
def async_check_sources(
    hass: HomeAssistant, entry: DaikinConfigEntry, display: WaterDisplay
) -> None:
    """Create or delete the issue of each measurement whose source is disabled."""
    registry = er.async_get(hass)
    for name in SOURCED:
        issue_id = source_issue_id(entry, name)
        entity_id = source_entity_id(hass, entry, display, name)
        entity = registry.async_get(entity_id) if entity_id is not None else None
        if entity is None or not entity.disabled:
            ir.async_delete_issue(hass, DOMAIN, issue_id)
            continue
        bus = display.sources.of(name)
        assert bus is not None
        other = Bus.UART if bus is Bus.CAN else Bus.CAN
        ir.async_create_issue(
            hass,
            DOMAIN,
            issue_id,
            is_fixable=True,
            is_persistent=False,
            severity=ir.IssueSeverity.WARNING,
            translation_key=ISSUE_SOURCE_DISABLED,
            translation_placeholders={
                "value": LABELS[name],
                "bus": bus.upper(),
                "other": other.upper(),
                "entity": entity.entity_id,
            },
            data={"entry_id": entry.entry_id, "name": name},
        )


@callback
def async_track_sources(
    hass: HomeAssistant, entry: DaikinConfigEntry, display: WaterDisplay
) -> CALLBACK_TYPE:
    """Check the sources again whenever the registry entry of one changes."""
    prefixes = (bus_unique_id(entry, Bus.CAN, ""), bus_unique_id(entry, Bus.UART, ""))

    @callback
    def _changed(event: Event[er.EventEntityRegistryUpdatedData]) -> None:
        entity = er.async_get(hass).async_get(event.data["entity_id"])
        if entity is not None and entity.unique_id.startswith(prefixes):
            async_check_sources(hass, entry, display)

    async_check_sources(hass, entry, display)
    return hass.bus.async_listen(er.EVENT_ENTITY_REGISTRY_UPDATED, _changed)


@callback
def async_remove_source_issues(hass: HomeAssistant, entry: DaikinConfigEntry) -> None:
    """Delete the issues of all measurements."""
    for name in SOURCED:
        ir.async_delete_issue(hass, DOMAIN, source_issue_id(entry, name))
