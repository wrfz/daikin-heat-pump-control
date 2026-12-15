"""WebSocket API for the panel and the card."""

from typing import Any, Final

import probatio

from homeassistant.auth.models import User
from homeassistant.components import websocket_api
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.loader import async_get_integration
from homeassistant.util import dt as dt_util

from .backups import BackupError, SettingsBackups
from .bridge.client import BridgeError
from .can.protocol import OWN_ID, ReadRequestError, parse_read_request
from .const import DOMAIN, Bus
from .coordinator import answer_values
from .dashboard import dashboard_entities, row_buses, shown_info_rows
from .debug import Line, dev_instance
from .debug_store import (
    MAX_LINES_PAGE,
    MAX_POINTS,
    RECORDING,
    DebugStore,
    LoadError,
    StoreError,
)
from .device import device_info, master_status
from .logic.defrost_stats import PERIODS, DefrostLog, season_start
from .logic.recording_goals import GOALS
from .panel import APPEARANCE_SCHEMA, frontend_version
from .recording import MINUTES, RecordingError, Recordings
from .runtime import DaikinConfigEntry
from .settings import MAX_CHANGES_PAGE, ChangeLog, matches
from .time_programs import TIME_PROGRAMS
from .water import DEFROSTS

ERR_NOT_LOADED: Final = "not_loaded"
# The duration of a recording, or "complete": until hot water, heating and defrost.


@callback
def async_setup_websocket(hass: HomeAssistant) -> None:
    """Register the WebSocket commands."""
    websocket_api.async_register_command(hass, ws_entities)
    websocket_api.async_register_command(hass, ws_panel_config)
    websocket_api.async_register_command(hass, ws_set_panel_config)
    websocket_api.async_register_command(hass, ws_subscribe_master)
    websocket_api.async_register_command(hass, ws_claim_master)
    websocket_api.async_register_command(hass, ws_time_programs_subscribe)
    websocket_api.async_register_command(hass, ws_defrosts_subscribe)
    websocket_api.async_register_command(hass, ws_dashboard_subscribe)
    websocket_api.async_register_command(hass, ws_time_programs_set)
    websocket_api.async_register_command(hass, ws_debug_info)
    websocket_api.async_register_command(hass, ws_recordings_subscribe)
    websocket_api.async_register_command(hass, ws_recording_start)
    websocket_api.async_register_command(hass, ws_recording_stop)
    websocket_api.async_register_command(hass, ws_recording_delete)
    websocket_api.async_register_command(hass, ws_can_send)
    websocket_api.async_register_command(hass, ws_store_subscribe)
    websocket_api.async_register_command(hass, ws_store_record)
    websocket_api.async_register_command(hass, ws_store_save)
    websocket_api.async_register_command(hass, ws_lines_subscribe)
    websocket_api.async_register_command(hass, ws_series_get)
    websocket_api.async_register_command(hass, ws_registers)
    websocket_api.async_register_command(hass, ws_register_raw)
    websocket_api.async_register_command(hass, ws_store_lines)
    websocket_api.async_register_command(hass, ws_store_clear)
    websocket_api.async_register_command(hass, ws_store_load)
    websocket_api.async_register_command(hass, ws_backups_subscribe)
    websocket_api.async_register_command(hass, ws_backup_create)
    websocket_api.async_register_command(hass, ws_backup_get)
    websocket_api.async_register_command(hass, ws_backup_import)
    websocket_api.async_register_command(hass, ws_backup_rename)
    websocket_api.async_register_command(hass, ws_backup_delete)
    websocket_api.async_register_command(hass, ws_settings_compare)
    websocket_api.async_register_command(hass, ws_settings_apply)
    websocket_api.async_register_command(hass, ws_changes_subscribe)
    websocket_api.async_register_command(hass, ws_changes)


def _loaded_entry(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg_id: int
) -> DaikinConfigEntry | None:
    """Return the loaded config entry, or send an error."""
    entries: list[DaikinConfigEntry] = hass.config_entries.async_loaded_entries(DOMAIN)
    if not entries:
        connection.send_error(
            msg_id, ERR_NOT_LOADED, "Daikin Heat Pump Control is not loaded"
        )
        return None
    return entries[0]


@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/entities"})
@callback
def ws_entities(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return the entity of every dashboard value and the info box rows."""
    if (entry := _loaded_entry(hass, connection, msg["id"])) is None:
        return
    connection.send_result(
        msg["id"],
        {
            "entities": dashboard_entities(hass, entry),
            "info": shown_info_rows(entry.options),
            "buses": row_buses(entry),
            "frontend": frontend_version(hass),
        },
    )


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/time_programs/subscribe",
        probatio.Optional("program"): probatio.Any(str, None),
    }
)
@callback
def ws_time_programs_subscribe(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send the time programs now and on every change; read what is old."""
    if (entry := _loaded_entry(hass, connection, msg["id"])) is None:
        return
    if (coordinator := entry.runtime_data.can) is None:
        connection.send_error(msg["id"], "no_can", "No CAN bus set up")
        return
    programs = coordinator.time_programs

    @callback
    def _state() -> None:
        connection.send_event(msg["id"], programs.state())

    remove_listener = coordinator.async_add_listener(TIME_PROGRAMS, _state)
    remove_view = programs.async_add_view(msg.get("program"))

    @callback
    def _unsubscribe() -> None:
        remove_listener()
        remove_view()

    connection.subscriptions[msg["id"]] = _unsubscribe
    connection.send_result(msg["id"])
    _state()


# Days of the daily bars and defrosts listed in the panel.
DEFROST_DAYS: Final = 30
DEFROST_EVENTS: Final = 50


def defrost_state(log: DefrostLog) -> dict[str, Any]:
    """Return the periods, the days and the last defrosts for the panel."""
    today = dt_util.now().date()
    return {
        "periods": {
            period: {
                "count": (totals := log.totals(period, today)).count,
                "seconds": round(totals.seconds),
            }
            for period in PERIODS
        },
        "season_start": season_start(today).isoformat(),
        "days": log.daily(today, DEFROST_DAYS),
        "events": list(reversed(log.events[-DEFROST_EVENTS:])),
        "running": None if log.running is None else log.running["start"],
    }


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/defrosts/subscribe"}
)
@callback
def ws_defrosts_subscribe(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send the defrost statistics now and on every change."""
    if (entry := _loaded_entry(hass, connection, msg["id"])) is None:
        return
    water = entry.runtime_data.water
    log = water.defrosts if water is not None else None
    if water is None or log is None:
        connection.send_error(msg["id"], "no_defrosts", "No defrost statistics")
        return

    @callback
    def _state() -> None:
        connection.send_event(msg["id"], defrost_state(log))

    connection.subscriptions[msg["id"]] = water.async_add_listener(DEFROSTS, _state)
    connection.send_result(msg["id"])
    _state()


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/dashboard/subscribe"}
)
@callback
def ws_dashboard_subscribe(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Note a shown dashboard while the subscription lasts: its values go first."""
    if (entry := _loaded_entry(hass, connection, msg["id"])) is None:
        return
    if (coordinator := entry.runtime_data.can) is None:
        connection.send_result(msg["id"])
        return
    connection.subscriptions[msg["id"]] = coordinator.async_add_dashboard_view()
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/time_programs/set",
        probatio.Required("program"): str,
        probatio.Required("days"): str,
        probatio.Required("cycles"): list,
    }
)
@websocket_api.async_response
async def ws_time_programs_set(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Write the cycles of a day or block of a time program."""
    if (entry := _loaded_entry(hass, connection, msg["id"])) is None:
        return
    if (coordinator := entry.runtime_data.can) is None:
        connection.send_error(msg["id"], "no_can", "No CAN bus set up")
        return
    await coordinator.time_programs.async_set(
        msg["program"], msg["days"], msg["cycles"]
    )
    connection.send_result(msg["id"])


@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/panel_config"})
@callback
def ws_panel_config(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return the appearance of the panel."""
    if (entry := _loaded_entry(hass, connection, msg["id"])) is None:
        return
    connection.send_result(msg["id"], {"config": entry.runtime_data.panel.config})


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/panel_config/set",
        probatio.Required("config"): APPEARANCE_SCHEMA,
    }
)
@websocket_api.async_response
async def ws_set_panel_config(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Store the appearance of the panel."""
    if (entry := _loaded_entry(hass, connection, msg["id"])) is None:
        return
    await entry.runtime_data.panel.async_save(msg["config"])
    connection.send_result(msg["id"], {"config": entry.runtime_data.panel.config})


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/master/subscribe"}
)
@callback
def ws_subscribe_master(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send the master status now and whenever it changes."""
    if (entry := _loaded_entry(hass, connection, msg["id"])) is None:
        return
    last: dict[str, Any] = master_status(entry)

    @callback
    def _changed() -> None:
        nonlocal last
        status = master_status(entry)
        if status != last:
            last = status
            connection.send_event(msg["id"], status)

    unsubs: list[CALLBACK_TYPE] = [
        node.async_add_listener(_changed) for node in entry.runtime_data.nodes.values()
    ]

    @callback
    def _unsubscribe() -> None:
        for unsub in unsubs:
            unsub()

    connection.subscriptions[msg["id"]] = _unsubscribe
    connection.send_result(msg["id"])
    connection.send_event(msg["id"], last)


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/master/claim"})
@websocket_api.async_response
async def ws_claim_master(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Make this instance the master of all connected bridges."""
    if (entry := _loaded_entry(hass, connection, msg["id"])) is None:
        return
    try:
        for node in entry.runtime_data.nodes.values():
            if node.bridge_ready:
                await node.async_claim()
    except (BridgeError, HomeAssistantError) as err:
        connection.send_error(msg["id"], "claim_failed", str(err))
        return
    connection.send_result(msg["id"], master_status(entry))


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/debug/info"})
@websocket_api.async_response
async def ws_debug_info(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return the buses the debug panel can show and the data of the devices."""
    if (entry := _loaded_entry(hass, connection, msg["id"])) is None:
        return
    integration = await async_get_integration(hass, DOMAIN)
    connection.send_result(
        msg["id"],
        {
            "buses": [bus.value for bus in Bus if bus in entry.runtime_data.channels],
            "device": device_info(entry, str(integration.version)),
            "dev": dev_instance(),
            "frontend": frontend_version(hass),
        },
    )


def _recordings(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg_id: int
) -> Recordings | None:
    """Return the recordings of the loaded entry, or send an error."""
    if (entry := _loaded_entry(hass, connection, msg_id)) is None:
        return None
    recordings = entry.runtime_data.recordings
    assert recordings is not None
    return recordings


@websocket_api.require_admin
@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/debug/recordings/subscribe"}
)
@websocket_api.async_response
async def ws_recordings_subscribe(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send the running recording and the list now and whenever they change."""
    if (recordings := _recordings(hass, connection, msg["id"])) is None:
        return
    await recordings.async_refresh_disk()

    @callback
    def _state(state: dict[str, Any]) -> None:
        connection.send_event(msg["id"], state)

    connection.subscriptions[msg["id"]] = recordings.async_subscribe(_state)
    connection.send_result(msg["id"])
    _state(recordings.state())


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/debug/recording/start",
        probatio.Required("minutes"): probatio.In(MINUTES),
        probatio.Optional("goals", default=[]): [probatio.In(GOALS)],
    }
)
@websocket_api.async_response
async def ws_recording_start(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Start a recording of the buses, with goals if chosen."""
    if (recordings := _recordings(hass, connection, msg["id"])) is None:
        return
    try:
        await recordings.async_start(msg["minutes"], msg["goals"])
    except RecordingError as err:
        connection.send_error(msg["id"], err.code, f"Recording not started: {err.code}")
        return
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/debug/recording/stop"}
)
@websocket_api.async_response
async def ws_recording_stop(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Stop the running recording; its file is kept."""
    if (recordings := _recordings(hass, connection, msg["id"])) is None:
        return
    await recordings.async_stop()
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/debug/recording/delete",
        probatio.Required("recording_id"): str,
    }
)
@websocket_api.async_response
async def ws_recording_delete(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Delete a finished recording."""
    if (recordings := _recordings(hass, connection, msg["id"])) is None:
        return
    try:
        await recordings.async_delete(msg["recording_id"])
    except RecordingError as err:
        connection.send_error(msg["id"], err.code, f"Recording not deleted: {err.code}")
        return
    connection.send_result(msg["id"])


# HomeAssistantError translation keys of a raw frame and their error codes.
_SEND_ERRORS: Final = {
    "not_master": "not_master",
    "bus_unavailable": "unavailable",
    "raw_not_sent": "not_sent",
}


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/debug/can/send",
        probatio.Required("data"): str,
    }
)
@websocket_api.async_response
async def ws_can_send(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send a CAN read request (development builds only); return the answer."""
    if not dev_instance():
        connection.send_error(msg["id"], "not_dev", "Only in a development build")
        return
    if (entry := _loaded_entry(hass, connection, msg["id"])) is None:
        return
    if (coordinator := entry.runtime_data.can) is None:
        connection.send_error(msg["id"], "no_can", "No CAN bus set up")
        return
    try:
        data = parse_read_request(msg["data"])
    except ReadRequestError as err:
        connection.send_error(msg["id"], "invalid", err.code)
        return
    try:
        answer = await coordinator.async_send_raw(data)
    except HomeAssistantError as err:
        code = _SEND_ERRORS.get(err.translation_key or "", "not_sent")
        connection.send_error(msg["id"], code, str(err))
        return
    connection.send_result(
        msg["id"],
        {
            "sent": f"{OWN_ID:03X}#{data.hex(' ').upper()}",
            "answer": None
            if answer is None
            else {
                "can_id": f"{answer.can_id:03X}",
                "data": answer.data.hex(" ").upper(),
                "values": answer_values(answer),
            },
        },
    )


ERR_NO_STORE: Final = "no_store"


def _debug_store(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg_id: int
) -> DebugStore | None:
    """Return the data store of the debug panel, or send an error."""
    if (entry := _loaded_entry(hass, connection, msg_id)) is None:
        return None
    if (store := entry.runtime_data.debug_store) is None:
        connection.send_error(msg_id, ERR_NO_STORE, "The debug panel is switched off")
    return store


_SPAN: Final[dict[Any, Any]] = {
    probatio.Optional("start"): int,
    probatio.Optional("end"): int,
    probatio.Optional("span"): probatio.All(int, probatio.Range(min=1)),
}


@websocket_api.require_admin
@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/debug/registers", **_SPAN}
)
@callback
def ws_registers(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send the registers of the logged frames in a time span and their bytes."""
    if (store := _debug_store(hass, connection, msg["id"])) is None:
        return
    kwargs = {key: msg[key] for key in ("start", "end", "span") if key in msg}
    connection.send_result(msg["id"], store.registers(**kwargs))


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/debug/register/raw",
        probatio.Required("register"): str,
        **_SPAN,
    }
)
@callback
def ws_register_raw(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send the payload changes of a register in a time span."""
    if (store := _debug_store(hass, connection, msg["id"])) is None:
        return
    kwargs = {key: msg[key] for key in ("start", "end", "span") if key in msg}
    connection.send_result(msg["id"], store.register_raw(msg["register"], **kwargs))


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/debug/series/get",
        probatio.Required("ids"): [str],
        probatio.Optional("start"): int,
        probatio.Optional("end"): int,
        probatio.Optional("points"): probatio.All(
            int, probatio.Range(min=4, max=MAX_POINTS)
        ),
        probatio.Optional("span"): probatio.All(int, probatio.Range(min=1)),
    }
)
@callback
def ws_series_get(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send the changes of values in a time span, numbers thinned."""
    if (store := _debug_store(hass, connection, msg["id"])) is None:
        return
    kwargs = {key: msg[key] for key in ("start", "end", "points", "span") if key in msg}
    connection.send_result(msg["id"], store.series(msg["ids"], **kwargs))


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/debug/lines",
        probatio.Optional("before"): int,
        probatio.Optional("after"): int,
        probatio.Optional("limit"): probatio.All(
            int, probatio.Range(min=1, max=MAX_LINES_PAGE)
        ),
        probatio.Optional("text"): str,
        probatio.Optional("buses"): [probatio.In([bus.value for bus in Bus])],
        probatio.Optional("calc"): bool,
    }
)
@websocket_api.async_response
async def ws_store_lines(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send a page of the lines of the data store, oldest first."""
    if (store := _debug_store(hass, connection, msg["id"])) is None:
        return
    kwargs = {
        key: msg[key]
        for key in ("before", "after", "limit", "text", "buses", "calc")
        if key in msg
    }
    connection.send_result(msg["id"], await store.async_lines(**kwargs))


@websocket_api.require_admin
@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/debug/store/clear"}
)
@websocket_api.async_response
async def ws_store_clear(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Empty the data store of the debug panel."""
    if (store := _debug_store(hass, connection, msg["id"])) is None:
        return
    await store.async_clear()
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/debug/store/load",
        probatio.Required("recording_id"): str,
    }
)
@websocket_api.async_response
async def ws_store_load(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Replace the data store of the debug panel by a finished recording."""
    if (store := _debug_store(hass, connection, msg["id"])) is None:
        return
    recordings = store.entry.runtime_data.recordings
    item = recordings.find(msg["recording_id"]) if recordings else None
    if recordings is None or item is None or not item.get("ended"):
        connection.send_error(msg["id"], "not_found", "No such finished recording")
        return
    try:
        await store.async_load(recordings.file(item["id"]), RECORDING, item["id"])
    except LoadError as err:
        connection.send_error(msg["id"], err.code, f"Not loaded: {err.code}")
        return
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/debug/store/subscribe"}
)
@callback
def ws_store_subscribe(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send the state of the data store now and whenever it changes."""
    if (store := _debug_store(hass, connection, msg["id"])) is None:
        return

    @callback
    def _state(state: dict[str, Any]) -> None:
        connection.send_event(msg["id"], state)

    connection.subscriptions[msg["id"]] = store.async_subscribe(_state)
    connection.send_result(msg["id"])
    _state(store.keys())


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/debug/store/record",
        probatio.Required("on"): bool,
    }
)
@websocket_api.async_response
async def ws_store_record(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Start or stop taking the live lines into the data store."""
    if (store := _debug_store(hass, connection, msg["id"])) is None:
        return
    try:
        await store.async_record(msg["on"])
    except StoreError as err:
        connection.send_error(msg["id"], err.code, f"Not possible: {err.code}")
        return
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/debug/store/save"}
)
@websocket_api.async_response
async def ws_store_save(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Keep the live data store as a finished recording."""
    if (store := _debug_store(hass, connection, msg["id"])) is None:
        return
    recordings = store.entry.runtime_data.recordings
    assert recordings is not None
    try:
        item = await recordings.async_save_store(store)
    except RecordingError as err:
        connection.send_error(msg["id"], err.code, f"Not saved: {err.code}")
        return
    connection.send_result(msg["id"], {"recording_id": item["id"]})


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/debug/lines/subscribe",
        probatio.Required("buses"): [probatio.In([bus.value for bus in Bus])],
        probatio.Optional("text", default=""): str,
        probatio.Optional("calc", default=True): bool,
    }
)
@callback
def ws_lines_subscribe(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send the new live lines of the data store while the subscription lasts."""
    if (store := _debug_store(hass, connection, msg["id"])) is None:
        return

    @callback
    def _lines(lines: list[Line]) -> None:
        connection.send_event(msg["id"], {"lines": lines})

    connection.subscriptions[msg["id"]] = store.async_subscribe_lines(
        msg["buses"], msg["text"], _lines, calc=msg["calc"]
    )
    connection.send_result(msg["id"])


# ------------------------------------------------------------ settings


def _backups(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg_id: int
) -> SettingsBackups | None:
    """Return the backups of the loaded entry, or send an error."""
    if (entry := _loaded_entry(hass, connection, msg_id)) is None:
        return None
    backups = entry.runtime_data.backups
    assert backups is not None
    return backups


def _backup_error(
    connection: websocket_api.ActiveConnection, msg_id: int, err: BackupError
) -> None:
    """Send the error of an action on the backups.

    A read timeout names the settings without a value, comma-separated.
    """
    missing = err.details.get("missing")
    message = ",".join(missing) if missing else err.code
    connection.send_error(msg_id, err.code, message)


def _user_name(user: User | None) -> str | None:
    return user.name if user is not None else None


@websocket_api.require_admin
@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/settings/backups/subscribe"}
)
@callback
def ws_backups_subscribe(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send the backups, the settings and whether this instance may write.

    Sent now and whenever one of them changes.
    """
    if (backups := _backups(hass, connection, msg["id"])) is None:
        return

    runtime = backups.entry.runtime_data
    last: dict[str, Any] = {}

    @callback
    def _state() -> None:
        nonlocal last
        state = {"backups": backups.summaries(), **backups.status()}
        if state != last:
            last = state
            connection.send_event(msg["id"], state)

    unsubs = [backups.async_subscribe(_state)]
    unsubs.extend(node.async_add_listener(_state) for node in runtime.nodes.values())

    @callback
    def _unsubscribe() -> None:
        for unsub in unsubs:
            unsub()

    connection.subscriptions[msg["id"]] = _unsubscribe
    connection.send_result(msg["id"])
    _state()


_NAME: Final = probatio.All(str, probatio.Length(min=1, max=100))
_BACKUP_ID: Final = probatio.All(str, probatio.Length(min=1, max=40))


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/settings/backup/create",
        probatio.Required("name"): _NAME,
    }
)
@websocket_api.async_response
async def ws_backup_create(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Back up the settings once every setting is known."""
    if (backups := _backups(hass, connection, msg["id"])) is None:
        return
    try:
        item = await backups.async_create(msg["name"], _user_name(connection.user))
    except BackupError as err:
        _backup_error(connection, msg["id"], err)
        return
    connection.send_result(msg["id"], item)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/settings/backup/get",
        probatio.Required("backup_id"): _BACKUP_ID,
    }
)
@callback
def ws_backup_get(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send a whole backup as in its file, for the download."""
    if (backups := _backups(hass, connection, msg["id"])) is None:
        return
    try:
        data = backups.get(msg["backup_id"])
    except BackupError as err:
        _backup_error(connection, msg["id"], err)
        return
    connection.send_result(msg["id"], data)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/settings/backup/import",
        probatio.Required("name"): _NAME,
        probatio.Required("content"): str,
    }
)
@websocket_api.async_response
async def ws_backup_import(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Keep the content of a backup file as a new backup."""
    if (backups := _backups(hass, connection, msg["id"])) is None:
        return
    try:
        item = await backups.async_import(
            msg["name"], msg["content"], _user_name(connection.user)
        )
    except BackupError as err:
        _backup_error(connection, msg["id"], err)
        return
    connection.send_result(msg["id"], item)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/settings/backup/rename",
        probatio.Required("backup_id"): _BACKUP_ID,
        probatio.Required("name"): _NAME,
    }
)
@websocket_api.async_response
async def ws_backup_rename(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Give a backup a new name."""
    if (backups := _backups(hass, connection, msg["id"])) is None:
        return
    try:
        await backups.async_rename(msg["backup_id"], msg["name"])
    except BackupError as err:
        _backup_error(connection, msg["id"], err)
        return
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/settings/backup/delete",
        probatio.Required("backup_id"): _BACKUP_ID,
    }
)
@websocket_api.async_response
async def ws_backup_delete(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Delete a backup."""
    if (backups := _backups(hass, connection, msg["id"])) is None:
        return
    try:
        await backups.async_delete(msg["backup_id"])
    except BackupError as err:
        _backup_error(connection, msg["id"], err)
        return
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/settings/compare",
        probatio.Required("backup_id"): _BACKUP_ID,
    }
)
@websocket_api.async_response
async def ws_settings_compare(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Compare a backup with the settings of the heat pump."""
    if (backups := _backups(hass, connection, msg["id"])) is None:
        return
    try:
        result = await backups.async_compare(msg["backup_id"])
    except BackupError as err:
        _backup_error(connection, msg["id"], err)
        return
    connection.send_result(msg["id"], result)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/settings/apply",
        probatio.Required("backup_id"): _BACKUP_ID,
        probatio.Required("keys"): [str],
    }
)
@websocket_api.async_response
async def ws_settings_apply(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Restore chosen settings of a backup; send an event per setting.

    The last event is `{"done": true, "before": <backup made before>}`.
    """
    if (backups := _backups(hass, connection, msg["id"])) is None:
        return
    connection.subscriptions[msg["id"]] = lambda: None
    connection.send_result(msg["id"])
    user = connection.user

    @callback
    def _result(result: dict[str, Any]) -> None:
        connection.send_event(msg["id"], result)

    try:
        before = await backups.async_restore(
            msg["backup_id"],
            msg["keys"],
            _user_name(user),
            user.id if user is not None else None,
            _result,
        )
    except BackupError as err:
        connection.send_event(
            msg["id"], {"error": err.code, "missing": err.details.get("missing")}
        )
        return
    connection.send_event(msg["id"], {"done": True, "before": before})


def _change_log(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg_id: int
) -> ChangeLog | None:
    """Return the change log of the loaded entry, or send an error."""
    if (entry := _loaded_entry(hass, connection, msg_id)) is None:
        return None
    if (can := entry.runtime_data.can) is None or can.changes is None:
        connection.send_error(msg_id, "no_can", "No CAN bus set up")
        return None
    return can.changes


_CHANGES_FILTER: Final[dict[Any, Any]] = {
    probatio.Optional("keys"): [str],
    probatio.Optional("sources"): [str],
    probatio.Optional("limit", default=100): probatio.All(
        int, probatio.Range(min=1, max=MAX_CHANGES_PAGE)
    ),
}


async def _user_names(hass: HomeAssistant) -> dict[str, str]:
    return {user.id: user.name or user.id for user in await hass.auth.async_get_users()}


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/settings/changes/subscribe",
        **_CHANGES_FILTER,
    }
)
@websocket_api.async_response
async def ws_changes_subscribe(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send the newest changes, then every new one that matches the filter."""
    if (log := _change_log(hass, connection, msg["id"])) is None:
        return
    keys = set(msg["keys"]) if msg.get("keys") else None
    sources = set(msg["sources"]) if msg.get("sources") else None
    users = await _user_names(hass)

    @callback
    def _new(entry: dict[str, Any]) -> None:
        if matches(entry, keys, sources):
            connection.send_event(msg["id"], {"new": entry})

    connection.subscriptions[msg["id"]] = log.async_subscribe(_new)
    connection.send_result(msg["id"])
    page = log.page(keys=keys, sources=sources, limit=msg["limit"])
    connection.send_event(msg["id"], {**page, "users": users})


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/settings/changes",
        probatio.Required("before"): int,
        **_CHANGES_FILTER,
    }
)
@callback
def ws_changes(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send older changes: those before an entry id."""
    if (log := _change_log(hass, connection, msg["id"])) is None:
        return
    connection.send_result(
        msg["id"],
        log.page(
            keys=msg.get("keys"),
            sources=msg.get("sources"),
            limit=msg["limit"],
            before=msg["before"],
        ),
    )
