"""Constants for the Daikin Heat Pump Control integration."""

from enum import StrEnum
from typing import Final

DOMAIN: Final = "daikin_heat_pump_control"

DEFAULT_PORT: Final = 6053
CLIENT_INFO: Final = "Daikin Heat Pump Control"

CONF_NODES: Final = "nodes"
CONF_NOISE_PSK: Final = "noise_psk"
CONF_NODE_NAME: Final = "name"
CONF_CAN_NODE: Final = "can_node"
CONF_UART_NODE: Final = "uart_node"
CONF_OUTDOOR_UNIT: Final = "outdoor_unit"
CONF_UART_PROTOCOL: Final = "uart_protocol"
# Protocol found by the automatic detection (entry data, not an option).
CONF_UART_DETECTED_PROTOCOL: Final = "uart_detected_protocol"

ESPHOME_DOMAIN: Final = "esphome"
ESPHOME_CONF_NOISE_PSK: Final = "noise_psk"
ESPHOME_CONF_DEVICE_NAME: Final = "device_name"

PROJECT_NAME_PREFIX: Final = "wrfz.daikin_"
PROJECT_NAME_PATTERN: Final = "wrfz.daikin_*"


class Bus(StrEnum):
    """Bus served by a bridge node."""

    CAN = "can"
    UART = "uart"


BUS_CONF: Final[dict[Bus, str]] = {Bus.CAN: CONF_CAN_NODE, Bus.UART: CONF_UART_NODE}


class UartProtocol(StrEnum):
    """UART protocol of the indoor unit."""

    AUTO = "auto"
    I = "i"  # noqa: E741
    S = "s"


OUTDOOR_UNITS: Final = (
    "RRLQ004CAV3",
    "RRLQ006CAV3",
    "RRLQ008CAV3",
    "RRLQ011CAW1",
    "ERLQ016CAW1",
    "ERLQ016CAV3",
    "ERGA04EAV3",
    "ERGA06EAV3",
    "ERGA08DAV3",
    "ERGA08EAV3",
    "ERGA08EAV3H",
    "RRGA08DAV3",
    "RRLQ008BAV3",
    "RDLQ014AA6V3",
)

# Actions offered by the bridge firmware.
ACTION_BRIDGE_INFO: Final = "daikin_bridge_info"
ACTION_CAN_EXCHANGE: Final = "daikin_can_exchange"
ACTION_UART_EXCHANGE: Final = "daikin_uart_exchange"
ACTION_BRIDGE_CLAIM: Final = "daikin_bridge_claim"
ACTION_BRIDGE_RESTART: Final = "daikin_bridge_restart"
# Argument with which the bridge tells its clients apart.
ARG_CLIENT: Final = "client"
BUS_EXCHANGE_ACTION: Final[dict[Bus, str]] = {
    Bus.CAN: ACTION_CAN_EXCHANGE,
    Bus.UART: ACTION_UART_EXCHANGE,
}

# Manifest actions of the previous ESPHome components, used to recognise a node
# that still runs the previous firmware.
LEGACY_MANIFEST_ACTIONS: Final[dict[str, Bus]] = {
    "rotex_can_manifest": Bus.CAN,
    "rotex_uart_manifest": Bus.UART,
}

EXCHANGE_INTERVAL: Final = 0.2
# While values are still missing: exchange this soon after the previous one to
# see the answer early. Bridges from FAST_BRIDGE_VERSION send right after an
# own frame and its answer.
FAST_EXCHANGE_INTERVAL: Final = 0.01
FAST_BRIDGE_VERSION: Final = "2.2.0"
INFO_INTERVAL: Final = 60.0
CONNECT_TIMEOUT: Final = 10.0
ACTION_TIMEOUT: Final = 3.0
RECONNECT_MIN_DELAY: Final = 1.0
RECONNECT_MAX_DELAY: Final = 60.0

ISSUE_NO_BRIDGE_FIRMWARE: Final = "no_bridge_firmware"
ISSUE_BRIDGE_FIRMWARE_OUTDATED: Final = "bridge_firmware_outdated"
ISSUE_BRIDGE_FIRMWARE_UPDATE: Final = "bridge_firmware_update"
# Bridge firmware that serves several clients.
MIN_BRIDGE_VERSION: Final = "2.0.0"
# Bridge firmware in this repository (esphome/components/daikin_bridge).
LATEST_BRIDGE_VERSION: Final = "2.2.0"

# Become the master of the bridges after every connection.
CONF_PREFERRED_MASTER: Final = "preferred_master"

# Polling of the CAN values (seconds).
CONF_SCAN_INTERVAL: Final = "scan_interval"
CONF_GROUP_INTERVAL_PREFIX: Final = "interval_"
DEFAULT_SCAN_INTERVAL: Final = 30.0
MIN_SCAN_INTERVAL: Final = 1.0
MAX_SCAN_INTERVAL: Final = 3600.0
TV_MAX_POLL_INTERVAL: Final = 2.0

# Checks of the error code: sensor offsets (K) and spread limits (K).
CONF_TV_OFFSET: Final = "tv_offset"
CONF_TVBH_OFFSET: Final = "tvbh_offset"
CONF_TR_OFFSET: Final = "tr_offset"
CONF_MAX_SPREAD_TVBH_TV: Final = "max_spread_tvbh_tv"
CONF_MAX_SPREAD_TVBH_TR: Final = "max_spread_tvbh_tr"
# Flow and return (CAN/UART): bus of Tv, Tr and TvBH and whether the other bus
# is shown too.
CONF_FLOW_SOURCE: Final = "flow_source"
CONF_RETURN_SOURCE: Final = "return_source"
CONF_TVBH_SOURCE: Final = "tvbh_source"
CONF_FLOW_SHOW_OTHER: Final = "flow_show_other"
CONF_RETURN_SHOW_OTHER: Final = "return_show_other"
CONF_TVBH_SHOW_OTHER: Final = "tvbh_show_other"
# Entry data: the flow and return settings last applied to the entities.
CONF_WATER_DISPLAY_APPLIED: Final = "water_display_applied"
DEFAULT_MAX_SPREAD: Final = 0.3

# Dashboard (panel and card).
# Indoor unit, only shown (diagnostics, debug log).
CONF_INDOOR_UNIT: Final = "indoor_unit"

CONF_SHOW_PANEL: Final = "show_panel"
CONF_SHOW_DEBUG_PANEL: Final = "show_debug_panel"
CONF_INFO_ROWS: Final = "info_rows"
CONF_SHOW_COP: Final = "show_cop"
# Spread, thermal power, COP and EER: the smoothed value, the instant value or both.
# Option of earlier versions (which values of spread, power, COP and EER the
# dashboard shows), removed by the migration to minor version 5.
CONF_SMOOTHING: Final = "smoothing"
CONF_EXTERNAL_PREFIX: Final = "external_"
PANEL_URL_PATH: Final = "daikin-heat-pump"
PANEL_ICON: Final = "mdi:heat-pump"
PANEL_ELEMENT: Final = "daikin-heat-pump-panel"
DEBUG_PANEL_URL_PATH: Final = "daikin-debugger"
DEBUG_PANEL_ICON: Final = "mdi:bug"
DEBUG_PANEL_ELEMENT: Final = "daikin-debugger-panel"
DEBUG_PANEL_TITLE: Final = "Debugger"
FRONTEND_URL: Final = f"/{DOMAIN}/frontend"
FRONTEND_MODULE: Final = "daikin-heat-pump.js"

# Service to send a raw CAN frame.
SERVICE_SEND_RAW_CAN: Final = "send_raw_can"
SERVICE_SET_TIME_PROGRAM: Final = "set_time_program"
ATTR_DATA: Final = "data"
ATTR_CONFIG_ENTRY_ID: Final = "config_entry_id"
