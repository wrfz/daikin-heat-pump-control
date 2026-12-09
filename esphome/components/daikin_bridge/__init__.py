"""Bridge between Home Assistant and the CAN / UART bus of a Daikin heat pump.

The component has no protocol knowledge. It buffers received data, sends
data handed over by the integration (CAN frames only after the bus was quiet
for a while) and reports diagnostic values. It registers its API actions
itself, so they always match the component.

The ESPHome project (name and version) is set by the component from the
configured buses, so the node is recognised and always reports the version
of the component it runs.

Several clients may use the bridge; only the master sends. No other component
may send on the buses of the bridge, which the final validation checks.
"""

import re

import esphome.codegen as cg
from esphome.components import canbus, uart
import esphome.config_validation as cv
import esphome.final_validate as fv
from esphome.const import CONF_ID, __version__ as ESPHOME_VERSION

CODEOWNERS = ["@wrfz"]
DEPENDENCIES = ["api"]
AUTO_LOAD = ["json"]

BRIDGE_VERSION = "2.2.0"
# The API types of the actions (ProgmemStringRef) exist since this version.
MIN_ESPHOME_VERSION = (2026, 11, 0)

CONF_CAN = "can"
CONF_UART = "uart"
CONF_CANBUS_ID = "canbus_id"
CONF_UART_ID = "uart_id"
CONF_BUFFER_SIZE = "buffer_size"
CONF_SEND_QUEUE_SIZE = "send_queue_size"
CONF_QUIET_TIME = "quiet_time"
CONF_OWN_GAP = "own_gap"

DOMAIN = "daikin_bridge"
# Components that talk to the heat pump themselves.
CONFLICTING_COMPONENTS = ("daikin_rotex_can", "daikin_rotex_uart")
# API actions the component registers itself.
ACTIONS = (
    "daikin_bridge_info",
    "daikin_bridge_claim",
    "daikin_bridge_restart",
    "daikin_can_exchange",
    "daikin_uart_exchange",
)
# Actions that send on a bus, with the key that names the bus.
SEND_ACTIONS = {"canbus.send": CONF_CANBUS_ID, "uart.write": CONF_ID}

daikin_bridge_ns = cg.esphome_ns.namespace("daikin_bridge")
DaikinBridge = daikin_bridge_ns.class_("DaikinBridge", cg.Component)

CAN_SCHEMA = cv.Schema(
    {
        cv.GenerateID(CONF_CANBUS_ID): cv.use_id(canbus.CanbusComponent),
        cv.Optional(CONF_BUFFER_SIZE, default=256): cv.int_range(min=16, max=2048),
        cv.Optional(CONF_SEND_QUEUE_SIZE, default=16): cv.int_range(min=1, max=64),
        # Quiet after a frame of another participant.
        cv.Optional(CONF_QUIET_TIME, default="250ms"): cv.positive_time_period_milliseconds,
        # Quiet after an own frame and the frames right after it (its answer).
        cv.Optional(CONF_OWN_GAP, default="20ms"): cv.positive_time_period_milliseconds,
    }
)

UART_SCHEMA = cv.Schema(
    {
        cv.GenerateID(CONF_UART_ID): cv.use_id(uart.UARTComponent),
        cv.Optional(CONF_BUFFER_SIZE, default=1024): cv.int_range(min=64, max=8192),
    }
)

def esphome_version(text: str) -> tuple[int, int, int]:
    """Return year, month and patch of an ESPHome version such as 2026.11.0b1."""
    year, month, patch = ([int(part) for part in re.findall(r"\d+", text)] + [0, 0, 0])[:3]
    return year, month, patch


def check_esphome_version(config, version: str = ESPHOME_VERSION):
    """Refuse ESPHome versions older than the component needs."""
    if esphome_version(version) < MIN_ESPHOME_VERSION:
        required = ".".join(str(part) for part in MIN_ESPHOME_VERSION)
        raise cv.Invalid(
            f"daikin_bridge needs ESPHome {required} or later, this is ESPHome "
            f"{version}. Update ESPHome (the ESPHome Builder or the app in Home "
            "Assistant) and build again."
        )
    return config


CONFIG_SCHEMA = cv.All(
    check_esphome_version,
    cv.Schema(
        {
            cv.GenerateID(): cv.declare_id(DaikinBridge),
            cv.Optional(CONF_CAN): CAN_SCHEMA,
            cv.Optional(CONF_UART): UART_SCHEMA,
        }
    ).extend(cv.COMPONENT_SCHEMA),
    cv.has_at_least_one_key(CONF_CAN, CONF_UART),
)


def _bus_users(node, bus_id, path):
    """Yield the paths in a config subtree that use the bus `bus_id`."""
    if isinstance(node, dict):
        for key, value in node.items():
            if key in SEND_ACTIONS and isinstance(value, dict):
                if str(value.get(SEND_ACTIONS[key])) == bus_id:
                    yield [*path, key]
                continue
            if key in (CONF_CANBUS_ID, CONF_UART_ID) and str(value) == bus_id:
                yield [*path, key]
                continue
            yield from _bus_users(value, bus_id, [*path, key])
    elif isinstance(node, list):
        for index, item in enumerate(node):
            yield from _bus_users(item, bus_id, [*path, index])


def _final_validate(config):
    """Reject other components that send to the heat pump on this ESP."""
    full_config = fv.full_config.get()
    if "project" in full_config.get("esphome", {}):
        raise cv.Invalid(
            "The Daikin bridge sets 'esphome: project:' itself; remove it from "
            "your configuration."
        )
    for action in full_config.get("api", {}).get("actions", []):
        if action.get("action") in ACTIONS:
            raise cv.Invalid(
                f"The API action '{action['action']}' comes with the Daikin bridge "
                "component; remove it from the 'api:' section."
            )
    for component in CONFLICTING_COMPONENTS:
        if component in full_config:
            raise cv.Invalid(
                f"'{component}' cannot run next to the Daikin bridge: only one "
                "of them may talk to the heat pump. Remove it from this node."
            )
    for bus, key in ((CONF_CAN, CONF_CANBUS_ID), (CONF_UART, CONF_UART_ID)):
        if (bus_config := config.get(bus)) is None:
            continue
        bus_id = str(bus_config[key])
        for domain, domain_config in full_config.items():
            if domain == DOMAIN:
                continue
            for path in _bus_users(domain_config, bus_id, [domain]):
                raise cv.Invalid(
                    f"'{bus_id}' is used by the Daikin bridge; nothing else may "
                    f"send on it ({'->'.join(map(str, path))}).",
                )
    return config


FINAL_VALIDATE_SCHEMA = _final_validate


async def to_code(config):
    """Generate the component."""
    var = cg.new_Pvariable(config[CONF_ID])
    await cg.register_component(var, config)
    cg.add_define("DAIKIN_BRIDGE_VERSION", BRIDGE_VERSION)
    buses = "_".join(bus for bus in (CONF_CAN, CONF_UART) if bus in config)
    project = f"wrfz.daikin_{buses}_bridge"
    cg.add_define("ESPHOME_PROJECT_NAME", project)
    cg.add_define("ESPHOME_PROJECT_VERSION", BRIDGE_VERSION)
    cg.add_define("ESPHOME_PROJECT_VERSION_30", BRIDGE_VERSION[:29])
    # The component registers its actions with responses at the API server.
    cg.add_define("USE_API_USER_DEFINED_ACTIONS")
    cg.add_define("USE_API_CUSTOM_SERVICES")
    cg.add_define("USE_API_USER_DEFINED_ACTION_RESPONSES")
    cg.add_define("USE_API_USER_DEFINED_ACTION_RESPONSES_JSON")
    if can_config := config.get(CONF_CAN):
        cg.add_define("USE_DAIKIN_BRIDGE_CAN")
        bus = await cg.get_variable(can_config[CONF_CANBUS_ID])
        cg.add(var.set_canbus(bus))
        cg.add(var.set_can_buffer_size(can_config[CONF_BUFFER_SIZE]))
        cg.add(var.set_can_send_queue_size(can_config[CONF_SEND_QUEUE_SIZE]))
        cg.add(var.set_quiet_time(can_config[CONF_QUIET_TIME].total_milliseconds))
        cg.add(var.set_own_gap(can_config[CONF_OWN_GAP].total_milliseconds))
    if uart_config := config.get(CONF_UART):
        cg.add_define("USE_DAIKIN_BRIDGE_UART")
        bus = await cg.get_variable(uart_config[CONF_UART_ID])
        cg.add(var.set_uart(bus))
        cg.add(var.set_uart_buffer_size(uart_config[CONF_BUFFER_SIZE]))
    # After the API server set its own actions (its code runs first).
    cg.add(var.register_actions())
