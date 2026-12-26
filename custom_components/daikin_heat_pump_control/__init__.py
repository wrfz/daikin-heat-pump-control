"""The Daikin Heat Pump Control integration."""

import asyncio
from dataclasses import dataclass
from functools import partial
import logging
from typing import Final

from homeassistant.const import EVENT_HOMEASSISTANT_STOP, Platform
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import ConfigEntryAuthFailed, ConfigEntryNotReady
from homeassistant.helpers import (
    config_validation as cv,
    device_registry as dr,
    entity_registry as er,
    issue_registry as ir,
)
from homeassistant.helpers.typing import ConfigType

from . import water
from .backups import SettingsBackups
from .bridge.client import BridgeAuthError, BridgeConnectionError, Firmware
from .bridge.node import BridgeNode, CanChannel, UartChannel
from .can.table import can_values
from .const import (
    BUS_CONF,
    CONF_EXTERNAL_PREFIX,
    CONF_INDOOR_UNIT,
    CONF_INFO_ROWS,
    CONF_NODE_NAME,
    CONF_NODES,
    CONF_NOISE_PSK,
    CONF_OUTDOOR_UNIT,
    CONF_SHOW_COP,
    CONF_SHOW_DEBUG_PANEL,
    CONF_SMOOTHING,
    CONF_UART_DETECTED_PROTOCOL,
    CONF_UART_PROTOCOL,
    CONF_WATER_DISPLAY_APPLIED,
    DEFAULT_PORT,
    DOMAIN,
    ISSUE_BRIDGE_FIRMWARE_UPDATE,
    ISSUE_NO_BRIDGE_FIRMWARE,
    Bus,
)
from .coordinator import (
    OPTIMIZED_DEFROSTING,
    CanCoordinator,
    entity_defaults,
    error_settings,
    polling_intervals,
)
from .dashboard import COP, info_rows_with
from .debug import bus_log
from .debug_state import async_track_debug_state
from .debug_store import DebugExportView, DebugImportView, DebugStore
from .defrost_import import async_import_defrosts
from .entity import (
    async_register_devices,
    async_update_bridge_device,
    bridge_device_identifier,
    bus_device_identifier,
    bus_unique_id,
    can_unique_id,
)
from .indoor import (
    indoor_defrost_optimization,
    indoor_hot_water_step,
    indoor_omitted,
    indoor_protocol,
)
from .migration import LegacyMigration
from .panel import async_register_panel, async_setup_frontend
from .recording import RESTART, Recordings, RecordingView
from .runtime import DaikinConfigEntry, DaikinRuntimeData
from .services import async_setup_services
from .settings import ChangeLog
from .storage import (
    CanStorage,
    CopStorage,
    DefrostStorage,
    MigrationStorage,
    PanelStorage,
    SurveyStorage,
)
from .uart.protocol import Protocol
from .uart.table import OutdoorUnit, outdoor_unit
from .uart_coordinator import UartCoordinator, resolve_protocol, uart_entities
from .water import Sources, WaterSide
from .water_sources import async_remove_source_issues, async_track_sources
from .websocket import async_setup_websocket

_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

# CAN entities no longer offered; their registry entries are removed. Switching
# the backup heater stages ("electric_heater", FA 0A 20) while heating stops
# the circulation pump and the controller reports a flow error (E9004).
REMOVED_CAN_ENTITIES: Final = ((Platform.SELECT, "electric_heater"),)

PLATFORMS: list[Platform] = [
    Platform.BINARY_SENSOR,
    Platform.BUTTON,
    Platform.NUMBER,
    Platform.SELECT,
    Platform.SENSOR,
    Platform.SWITCH,
]


def _assigned_buses(entry: DaikinConfigEntry) -> dict[str, set[Bus]]:
    """Return the buses assigned to each node MAC."""
    assigned: dict[str, set[Bus]] = {}
    for bus, key in BUS_CONF.items():
        if mac := entry.data.get(key):
            assigned.setdefault(mac, set()).add(bus)
    return assigned


def _create_nodes(
    hass: HomeAssistant, entry: DaikinConfigEntry
) -> dict[str, BridgeNode]:
    nodes: dict[str, BridgeNode] = {}
    stored = entry.data.get(CONF_NODES, {})
    for mac, buses in _assigned_buses(entry).items():
        config = stored.get(mac, {})
        nodes[mac] = BridgeNode(
            hass,
            entry,
            mac=mac,
            name=config.get(CONF_NODE_NAME, ""),
            host=config.get("host", ""),
            port=int(config.get("port", DEFAULT_PORT)),
            noise_psk=config.get(CONF_NOISE_PSK),
            buses=frozenset(buses),
        )
    return nodes


async def _async_stop_nodes(nodes: dict[str, BridgeNode]) -> None:
    await asyncio.gather(*(node.async_stop() for node in nodes.values()))


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up the services, the WebSocket API and the frontend module."""
    async_setup_services(hass)
    async_setup_websocket(hass)
    hass.http.register_view(RecordingView())
    hass.http.register_view(DebugImportView())
    hass.http.register_view(DebugExportView())
    await async_setup_frontend(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: DaikinConfigEntry) -> bool:
    """Set up Daikin Heat Pump Control from a config entry."""
    nodes = _create_nodes(hass, entry)
    results = await asyncio.gather(
        *(node.async_connect() for node in nodes.values()), return_exceptions=True
    )
    for node, result in zip(nodes.values(), results, strict=True):
        if isinstance(result, BridgeAuthError):
            await _async_stop_nodes(nodes)
            raise ConfigEntryAuthFailed(
                translation_domain=DOMAIN,
                translation_key="invalid_auth",
                translation_placeholders={"name": node.title},
            ) from result
    for node, result in zip(nodes.values(), results, strict=True):
        if isinstance(result, BridgeConnectionError):
            await _async_stop_nodes(nodes)
            raise ConfigEntryNotReady(
                translation_domain=DOMAIN,
                translation_key="cannot_connect",
                translation_placeholders={"name": node.title, "error": str(result)},
            ) from result
        if isinstance(result, BaseException):  # pragma: no cover
            await _async_stop_nodes(nodes)
            raise result

    channels = {
        bus: channel
        for node in nodes.values()
        for bus, channel in node.channels.items()
    }
    omitted = indoor_omitted(entry.options.get(CONF_INDOOR_UNIT))
    can_channel = channels.get(Bus.CAN)
    uart_channel = channels.get(Bus.UART)
    has_can = isinstance(can_channel, CanChannel)
    uart_setup = _uart_setup(entry) if isinstance(uart_channel, UartChannel) else None
    water_bus = Bus.CAN if has_can else Bus.UART
    electric = water.electric_source(
        entry.options.get(f"{CONF_EXTERNAL_PREFIX}electric_power"),
        uart_setup.entities if uart_setup is not None else None,
    )
    water_defaults: dict[str, bool] = {}
    if has_can or uart_setup is not None:
        water_defaults = water.defaults(
            has_can,
            uart_setup.entities if uart_setup is not None else (),
            electric is not None,
        )
    display = water.water_display(
        entry.options,
        entry.options.get(CONF_INDOOR_UNIT),
        can=has_can,
        uart=uart_setup is not None,
    )
    hidden = display.disabled_by_default()
    if CONF_WATER_DISPLAY_APPLIED in entry.data:
        # stored when the display settings switched entities; they no longer do
        data = {**entry.data}
        del data[CONF_WATER_DISPLAY_APPLIED]
        hass.config_entries.async_update_entry(entry, data=data)
    sources = display.sources
    water_active = (
        _active_keys(hass, entry, water_bus, water_defaults)
        if water_defaults
        else set()
    )
    water_needs = partial(_water_needs, water_active, sources, water_bus, electric)
    can = None
    if isinstance(channel := can_channel, CanChannel):
        storage = CanStorage(hass, entry.entry_id)
        await storage.async_load()
        defaults = entity_defaults()
        # V4/V5: the defrost optimization, on by default; unknown indoor unit:
        # off by default; other indoor units: none.
        defrost = indoor_defrost_optimization(entry.options.get(CONF_INDOOR_UNIT))
        if defrost is False:
            del defaults[OPTIMIZED_DEFROSTING]
            _async_remove_entity(hass, entry, Platform.SWITCH, OPTIMIZED_DEFROSTING)
        for key in omitted:
            defaults.pop(key, None)
            for platform in (Platform.SENSOR, Platform.BINARY_SENSOR):
                _async_remove_entity(hass, entry, platform, key)
        for platform, key in REMOVED_CAN_ENTITIES:
            _async_remove_entity(hass, entry, platform, key)
        defaults.update(dict.fromkeys(hidden[Bus.CAN], False))
        can = CanCoordinator(
            hass,
            channel,
            active=_active_keys(hass, entry, Bus.CAN, defaults) | water_needs(Bus.CAN),
            intervals=polling_intervals(entry.options),
            storage=storage,
            log=bus_log(hass),
            values=can_values(
                indoor_hot_water_step(entry.options.get(CONF_INDOOR_UNIT))
            ),
            defrost_default=defrost is True,
            omitted=omitted,
        )
        can.changes = ChangeLog(hass)
        await can.changes.async_load()
    uart = None
    if isinstance(channel := uart_channel, UartChannel):
        assert uart_setup is not None
        survey_storage = SurveyStorage(hass, entry.entry_id)
        await survey_storage.async_load()
        uart = _create_uart(
            hass,
            entry,
            channel,
            survey_storage,
            uart_setup,
            water_active=water_needs(Bus.UART),
            water_keys=set(water_defaults) if water_bus is Bus.UART else set(),
            hidden=hidden[Bus.UART],
        )
    water_side = None
    if water_defaults:
        defrost_storage = DefrostStorage(hass, entry.entry_id)
        await defrost_storage.async_load()
        cop_storage = CopStorage(hass, entry.entry_id)
        await cop_storage.async_load()
        water_side = WaterSide(
            entry,
            offered=water_defaults,
            can=can,
            uart=uart,
            sources=sources,
            active=water_active,
            settings=error_settings(entry.options),
            hass=hass,
            electric=electric,
            defrost_storage=defrost_storage,
            cop_storage=cop_storage,
        )
        if can is not None:
            can.water = water_side
        if uart is not None:
            uart.water = water_side
    if can is not None:
        entry.async_on_unload(can.async_start())
    if uart is not None:
        entry.async_on_unload(uart.async_start())
    if water_side is not None:
        entry.async_on_unload(water_side.async_start())
    panel = PanelStorage(hass, entry.entry_id)
    await panel.async_load()
    entry.runtime_data = DaikinRuntimeData(
        nodes=nodes,
        channels=channels,
        panel=panel,
        can=can,
        uart=uart,
        water=water_side,
        water_display=display,
    )
    migration_storage = MigrationStorage(hass, entry.entry_id)
    await migration_storage.async_load()
    migration = LegacyMigration(hass, entry, nodes, migration_storage)
    entry.runtime_data.migration = migration
    recordings = Recordings(hass, entry)
    await recordings.async_load()
    entry.runtime_data.recordings = recordings
    backups = SettingsBackups(hass, entry)
    await backups.async_load()
    entry.runtime_data.backups = backups
    debug_store = DebugStore(hass, entry)
    if entry.options.get(CONF_SHOW_DEBUG_PANEL, False):
        await debug_store.async_start()
        entry.runtime_data.debug_store = debug_store
    else:
        await debug_store.async_remove()
    _async_update_devices(hass, entry)
    _async_remove_stale_issues(hass, entry)

    async def _async_on_hass_stop(_event: Event) -> None:
        await recordings.async_stop(RESTART)
        if entry.runtime_data.debug_store is not None:
            await entry.runtime_data.debug_store.async_stop()
        await _async_stop_nodes(nodes)
        await _async_close_changes(entry)

    entry.async_on_unload(
        hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STOP, _async_on_hass_stop)
    )
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    if has_can and uart_setup is not None:
        entry.async_on_unload(async_track_sources(hass, entry, display))
    else:
        async_remove_source_issues(hass, entry)
    await async_register_panel(hass, entry)
    entry.async_on_unload(async_track_debug_state(hass, entry))
    for node in nodes.values():
        entry.async_on_unload(
            node.async_add_listener(partial(async_update_bridge_device, node))
        )
        entry.async_on_unload(
            node.async_add_listener(partial(_async_capture_legacy, entry, node))
        )
        _async_capture_legacy(entry, node)
        node.async_start()
    entry.async_create_task(
        hass, migration.async_check(), f"{DOMAIN} legacy statistics"
    )
    entry.async_create_background_task(
        hass, async_import_defrosts(hass, entry), f"{DOMAIN} recorded defrosts"
    )
    return True


@callback
def _async_capture_legacy(entry: DaikinConfigEntry, node: BridgeNode) -> None:
    """Remember the previous entities once per connection to the previous firmware."""
    migration = entry.runtime_data.migration
    if (
        migration is None
        or not node.connected
        or node.firmware is not Firmware.LEGACY
        or node.legacy_captured == node.connect_count
    ):
        return
    node.legacy_captured = node.connect_count

    async def _capture() -> None:
        await migration.async_capture(node, await node.async_read_legacy_manifest())

    entry.async_create_task(node.hass, _capture(), f"{DOMAIN} capture {node.title}")


def _active_keys(
    hass: HomeAssistant, entry: DaikinConfigEntry, bus: Bus, defaults: dict[str, bool]
) -> set[str]:
    """Return the keys of the enabled entities of a bus.

    Entities not registered yet count as their default; values that no
    enabled entity needs are not polled. Enabling an entity reloads the entry.
    Entities this integration registered as disabled that are enabled by
    default now are enabled first.
    """
    _async_enable_defaults(hass, entry, bus, defaults)
    registered: dict[str, bool] = {}
    prefix = bus_unique_id(entry, bus, "")
    for entity in er.async_entries_for_config_entry(er.async_get(hass), entry.entry_id):
        if entity.unique_id.startswith(prefix):
            registered[entity.unique_id.removeprefix(prefix)] = not entity.disabled
    return {key for key, default in defaults.items() if registered.get(key, default)}


@dataclass(frozen=True, slots=True)
class _UartSetup:
    """Unit, protocol and entities of the UART bus as configured."""

    unit: OutdoorUnit
    indoor: str | None
    protocol: Protocol | None
    may_detect: bool
    entities: dict[str, bool]


@callback
def _async_enable_defaults(
    hass: HomeAssistant, entry: DaikinConfigEntry, bus: Bus, defaults: dict[str, bool]
) -> None:
    """Enable the entities that are disabled by the integration but enabled by default.

    Home Assistant takes the default only when it registers an entity; a value
    enabled by default later (e.g. confirmed by a log) stays disabled
    otherwise. Entities disabled by the user stay as they are.
    """
    registry = er.async_get(hass)
    prefix = bus_unique_id(entry, bus, "")
    for entity in er.async_entries_for_config_entry(registry, entry.entry_id):
        if (
            entity.disabled_by is er.RegistryEntryDisabler.INTEGRATION
            and entity.unique_id.startswith(prefix)
            and defaults.get(entity.unique_id.removeprefix(prefix), False)
        ):
            _LOGGER.info("Enabling %s, enabled by default now", entity.entity_id)
            registry.async_update_entity(entity.entity_id, disabled_by=None)


def _uart_setup(entry: DaikinConfigEntry) -> _UartSetup:
    unit = outdoor_unit(entry.options.get(CONF_OUTDOOR_UNIT))
    indoor = indoor_protocol(entry.options.get(CONF_INDOOR_UNIT))
    protocol, may_detect = resolve_protocol(
        entry.options.get(CONF_UART_PROTOCOL),
        entry.data.get(CONF_UART_DETECTED_PROTOCOL),
        indoor,
    )
    omitted = indoor_omitted(entry.options.get(CONF_INDOOR_UNIT))
    return _UartSetup(
        unit, indoor, protocol, may_detect, uart_entities(unit, protocol, omitted)
    )


def _water_needs(
    active: set[str],
    sources: Sources,
    main: Bus,
    electric: water.Electric | None,
    bus: Bus,
) -> set[str]:
    """Return the keys a bus polls or keeps for the water side."""
    needed = water.needed_inputs(active, sources, bus, main)
    if water.TV_MAX in active and sources.flow is bus:
        needed.add(water.TV_MAX)
    if bus is Bus.UART:
        needed |= water.electric_needs(active, electric)
    return needed


def _create_uart(
    hass: HomeAssistant,
    entry: DaikinConfigEntry,
    channel: UartChannel,
    survey_storage: SurveyStorage,
    setup: _UartSetup,
    *,
    water_active: set[str],
    water_keys: set[str],
    hidden: set[str],
) -> UartCoordinator:
    """Create the UART coordinator for the configured unit and protocol.

    `water_active` are the keys the water side needs from UART; `water_keys`
    are its values when they keep the UART unique ids (no CAN); `hidden` are
    the measurements disabled by default on this bus.
    """
    unit, indoor, protocol = setup.unit, setup.indoor, setup.protocol
    entities = {
        key: enabled and key not in hidden for key, enabled in setup.entities.items()
    }
    if protocol is not None:
        _async_remove_other_entities(hass, entry, Bus.UART, set(entities) | water_keys)

    @callback
    def _on_detected(detected: Protocol) -> None:
        if indoor is not None and detected != indoor:
            _LOGGER.warning(
                "The indoor unit %s answers in UART protocol %s, its data says %s; "
                "check the indoor unit in the options",
                entry.options.get(CONF_INDOOR_UNIT),
                detected.upper(),
                indoor.upper(),
            )
        hass.config_entries.async_update_entry(
            entry, data={**entry.data, CONF_UART_DETECTED_PROTOCOL: detected.value}
        )
        hass.config_entries.async_schedule_reload(entry.entry_id)

    return UartCoordinator(
        hass,
        channel,
        unit=unit,
        protocol=protocol,
        may_detect=setup.may_detect,
        active=_active_keys(hass, entry, Bus.UART, entities)
        | (water_active - {water.TV_MAX}),
        on_detected=_on_detected,
        log=bus_log(hass),
        survey_storage=survey_storage,
        tv_max_publish_ms=round(polling_intervals(entry.options)[water.TV] * 1000)
        if water.TV_MAX in water_active
        else None,
        omitted=indoor_omitted(entry.options.get(CONF_INDOOR_UNIT)),
    )


def _async_remove_other_entities(
    hass: HomeAssistant, entry: DaikinConfigEntry, bus: Bus, keys: set[str]
) -> None:
    """Remove the entities of a bus that the current configuration does not offer."""
    registry = er.async_get(hass)
    prefix = bus_unique_id(entry, bus, "")
    for entity in er.async_entries_for_config_entry(registry, entry.entry_id):
        if (
            entity.unique_id.startswith(prefix)
            and entity.unique_id.removeprefix(prefix) not in keys
        ):
            _LOGGER.debug("Removing entity %s", entity.entity_id)
            registry.async_remove(entity.entity_id)


def _async_remove_entity(
    hass: HomeAssistant, entry: DaikinConfigEntry, platform: Platform, key: str
) -> None:
    """Remove a CAN entity the configuration no longer offers."""
    registry = er.async_get(hass)
    unique_id = can_unique_id(entry, key)
    if entity_id := registry.async_get_entity_id(platform, DOMAIN, unique_id):
        registry.async_remove(entity_id)


def _async_update_devices(hass: HomeAssistant, entry: DaikinConfigEntry) -> None:
    """Create the bridge and bus devices and remove those no longer used."""
    expected = async_register_devices(hass, entry)
    registry = dr.async_get(hass)
    for device in dr.async_entries_for_config_entry(registry, entry.entry_id):
        if not device.identifiers & expected:
            _LOGGER.debug("Removing stale device %s", device.name)
            registry.async_update_device(
                device.id, remove_config_entry_id=entry.entry_id
            )


def _async_remove_stale_issues(hass: HomeAssistant, entry: DaikinConfigEntry) -> None:
    current = {
        issue_id
        for node in entry.runtime_data.nodes.values()
        for issue_id in (node.issue_id, node.update_issue_id)
    }
    registry = ir.async_get(hass)
    for domain, issue_id in list(registry.issues):
        if (
            domain == DOMAIN
            and issue_id.startswith(
                (ISSUE_NO_BRIDGE_FIRMWARE, ISSUE_BRIDGE_FIRMWARE_UPDATE)
            )
            and issue_id not in current
        ):
            ir.async_delete_issue(hass, DOMAIN, issue_id)


async def async_migrate_entry(hass: HomeAssistant, entry: DaikinConfigEntry) -> bool:
    """Migrate the options of an older entry."""
    if entry.version > 1:
        return False
    # new rows of the info box, shown once in entries that chose their rows
    for minor, row, after in (
        (2, "system_diagnosis", "error_code"),
        (3, "room_thermostat", "mode_of_operating"),
    ):
        if entry.minor_version < minor:
            options = dict(entry.options)
            if isinstance(rows := options.get(CONF_INFO_ROWS), list):
                options[CONF_INFO_ROWS] = info_rows_with(rows, row, after)
            hass.config_entries.async_update_entry(
                entry, options=options, minor_version=minor
            )
    if entry.minor_version < 4:
        # the dashboard computes the COP; a switch shows it instead of a row
        options = dict(entry.options)
        options.pop(f"{CONF_EXTERNAL_PREFIX}cop", None)
        if isinstance(rows := options.get(CONF_INFO_ROWS), list):
            if COP not in rows:
                options[CONF_SHOW_COP] = False  # shown by default
            options[CONF_INFO_ROWS] = [row for row in rows if row != COP]
        hass.config_entries.async_update_entry(entry, options=options, minor_version=4)
    if entry.minor_version < 5:
        # the dashboard always shows the instant values of spread, power, COP and EER
        options = dict(entry.options)
        options.pop(CONF_SMOOTHING, None)
        hass.config_entries.async_update_entry(entry, options=options, minor_version=5)
    return True


async def _async_close_changes(entry: DaikinConfigEntry) -> None:
    """Write the change log of the settings; called once the bridges are stopped."""
    if (can := entry.runtime_data.can) is not None and can.changes is not None:
        await can.changes.async_close()


async def async_unload_entry(hass: HomeAssistant, entry: DaikinConfigEntry) -> bool:
    """Unload a config entry."""
    if (recordings := entry.runtime_data.recordings) is not None:
        await recordings.async_stop(RESTART)
    if (debug_store := entry.runtime_data.debug_store) is not None:
        await debug_store.async_stop()
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        await _async_stop_nodes(entry.runtime_data.nodes)
        await _async_close_changes(entry)
        if (water_side := entry.runtime_data.water) is not None:
            await water_side.async_save_cop()
    return unloaded


async def async_remove_entry(hass: HomeAssistant, entry: DaikinConfigEntry) -> None:
    """Remove the stored state of a removed config entry."""
    await CanStorage(hass, entry.entry_id).async_remove()
    await PanelStorage(hass, entry.entry_id).async_remove()
    await MigrationStorage(hass, entry.entry_id).async_remove()
    await SurveyStorage(hass, entry.entry_id).async_remove()
    await DefrostStorage(hass, entry.entry_id).async_remove()
    await CopStorage(hass, entry.entry_id).async_remove()
    await Recordings(hass, entry).async_remove()
    await DebugStore(hass, entry).async_remove()


async def async_remove_config_entry_device(
    hass: HomeAssistant, entry: DaikinConfigEntry, device: dr.DeviceEntry
) -> bool:
    """Allow removing devices that are no longer part of the configuration."""
    current = {bridge_device_identifier(mac) for mac in entry.runtime_data.nodes}
    current |= {
        bus_device_identifier(entry, bus) for bus in entry.runtime_data.channels
    }
    return not device.identifiers & current
