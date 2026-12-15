"""Runtime data of a config entry."""

from dataclasses import dataclass
from typing import TYPE_CHECKING

from homeassistant.config_entries import ConfigEntry

from .bridge.node import BridgeNode, BusChannel
from .const import Bus
from .coordinator import CanCoordinator
from .storage import PanelStorage
from .uart_coordinator import UartCoordinator
from .water import WaterDisplay, WaterSide

if TYPE_CHECKING:
    from .backups import SettingsBackups
    from .debug_store import DebugStore
    from .migration import LegacyMigration
    from .recording import Recordings


@dataclass(slots=True, kw_only=True)
class DaikinRuntimeData:
    """Objects shared by the platforms of a config entry."""

    nodes: dict[str, BridgeNode]
    channels: dict[Bus, BusChannel]
    panel: PanelStorage
    can: CanCoordinator | None = None
    uart: UartCoordinator | None = None
    water: WaterSide | None = None
    water_display: WaterDisplay | None = None
    migration: LegacyMigration | None = None
    recordings: Recordings | None = None
    backups: SettingsBackups | None = None
    # data store of the debug panel; None while the panel is switched off
    debug_store: DebugStore | None = None


type DaikinConfigEntry = ConfigEntry[DaikinRuntimeData]
