"""Tests for the backups of the settings and the change log against the simulator."""

import json
from pathlib import Path
from typing import Any
from unittest.mock import PropertyMock, patch

from freezegun.api import FrozenDateTimeFactory
import pytest
from pytest_homeassistant.common import MockUser
from pytest_homeassistant.typing import WebSocketGenerator

from custom_components.daikin_heat_pump_control.backups import (
    BACKUP_FORMAT,
    MAX_IMPORT_BYTES,
    backups_dir,
)
from custom_components.daikin_heat_pump_control.can.table import CAN_VALUES
from custom_components.daikin_heat_pump_control.coordinator import CanCoordinator
from custom_components.daikin_heat_pump_control.settings import (
    GROUP_OF,
    NOT_SETTINGS,
    SETTING_GROUPS,
    UNKNOWN,
    ChangeLog,
    ChangeSource,
    changes_path,
    context_source,
)
from homeassistant.components.number import (
    ATTR_VALUE,
    DOMAIN as NUMBER_DOMAIN,
    SERVICE_SET_VALUE,
)
from homeassistant.core import Context, HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.setup import async_setup_component

from helpers import (
    DOMAIN,
    ENTRY_ID,
    FULL_POLL,
    call_with_bus,
    daikin_entry,
    requested,
    run_bus,
    setup_can,
)
from sim.esp import SimulatedEsp
from sim.heat_pump import HeatPump

C = 0x180
HEATING_CURVE = (0xFA, 0x01, 0x0E)
FLOW_DAY = (0xFA, 0x01, 0x29)
MAX_FLOW = (0x28,)
MAX_FLOW_ENTITY = "number.daikin_can_max_flow_temperature"
SETTINGS = 64


async def _ready(
    hass: HomeAssistant,
    esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    disabled: tuple[str, ...] = (),
) -> Any:
    """Set up CAN with the number entities of `disabled` disabled by the user."""
    entry = daikin_entry(hass, can=esp)
    for key in disabled:
        er.async_get(hass).async_get_or_create(
            "number",
            DOMAIN,
            f"{ENTRY_ID}_can_{key}",
            config_entry=entry,
            disabled_by=er.RegistryEntryDisabler.USER,
        )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await run_bus(hass, freezer, FULL_POLL)
    return entry


async def _send(
    client: Any,
    hass: HomeAssistant,
    freezer: FrozenDateTimeFactory,
    message: dict[str, Any],
    seconds: float = 1,
) -> dict[str, Any]:
    await client.send_json_auto_id({**message, "type": f"{DOMAIN}/{message['type']}"})
    await run_bus(hass, freezer, seconds)
    return await client.receive_json()


def _changes(entry: Any) -> ChangeLog:
    changes = entry.runtime_data.can.changes
    assert changes is not None
    return changes


def test_groups_hold_every_setting() -> None:
    """Every written value except the hot water run is in exactly one group."""
    grouped = [key for keys in SETTING_GROUPS.values() for key in keys]
    assert len(grouped) == len(set(grouped)) == len(GROUP_OF)
    written = {value.key for value in CAN_VALUES if value.can_write}
    assert set(grouped) == written - NOT_SETTINGS


async def test_paths_and_sources(hass: HomeAssistant) -> None:
    """The files lie in the folder of the integration; no context: no user."""
    assert changes_path(hass) == Path(
        hass.config.path("daikin_heat_pump_control", "changes.json")
    )
    assert backups_dir(hass) == Path(
        hass.config.path("daikin_heat_pump_control", "backups")
    )
    assert context_source(hass, None) == ChangeSource(source="home_assistant")


def test_change_source_without_empty_fields() -> None:
    """Only the fields of a source that are set go into an entry."""
    assert ChangeSource(source="integration", reason="raw").as_dict() == {
        "source": "integration",
        "reason": "raw",
    }


async def test_create_reads_disabled_settings(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    settings_folder: Path,
    hass_admin_user: MockUser,
) -> None:
    """A backup waits for the settings that are not polled; they are read once."""
    entry = await _ready(hass, can_esp, freezer, ("heating_curve",))
    coordinator = entry.runtime_data.can
    assert coordinator.scheduler.passive_keys == ["heating_curve"]
    assert coordinator.missing_settings() == ["heating_curve"]
    assert requested(can_esp, HEATING_CURVE) == 0

    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": f"{DOMAIN}/settings/backups/subscribe"})
    assert (await client.receive_json())["success"]
    event = (await client.receive_json())["event"]
    assert event["backups"] == []
    assert event["can"]
    assert event["master"]
    assert len(event["settings"]) == SETTINGS
    assert event["settings"][0] == {
        "key": "operating_mode",
        "group": "operation",
        "platform": "select",
        "unit": None,
    }

    first = await _send(
        client, hass, freezer, {"type": "settings/backup/create", "name": "Winter"}
    )
    second = await client.receive_json()
    response, event = (
        (first, second["event"]) if "result" in first else (second, first["event"])
    )
    assert response["success"], response
    item = response["result"]
    assert item["name"] == "Winter"
    assert item["origin"] == "manual"
    assert item["user"] == hass_admin_user.name
    assert item["count"] == SETTINGS
    assert item["device"]["rocon_software"] == "366-02 G"
    assert event["backups"] == [item]
    assert requested(can_esp, HEATING_CURVE) == 1

    [path] = (settings_folder / "backups").glob("*.json")
    assert path.stem == item["id"]
    data = json.loads(path.read_text(encoding="utf-8"))
    assert data["format"] == BACKUP_FORMAT
    assert data["version"] == 1
    assert data["values"]["heating_curve"] == {"state": 0.55, "raw": 55}
    assert data["values"]["operating_mode"]["state"] == "heating"
    assert "1_dhw" not in data["values"]

    response = await _send(
        client, hass, freezer, {"type": "settings/backup/get", "backup_id": item["id"]}
    )
    assert response["result"] == data


async def test_create_times_out(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
    settings_folder: Path,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Without an answer for a minute there is no backup; the panel gets the keys."""
    heat_pump.can_silent.add((C, HEATING_CURVE))
    await _ready(hass, can_esp, freezer, ("heating_curve",))
    client = await hass_ws_client(hass)
    response = await _send(
        client,
        hass,
        freezer,
        {"type": "settings/backup/create", "name": "x"},
        seconds=61,
    )
    assert response["error"]["code"] == "read_timeout"
    assert response["error"]["message"] == "heating_curve"
    assert "Settings not read within 60.0 s: heating_curve" in caplog.text
    # asked again every 10 s
    assert requested(can_esp, HEATING_CURVE) >= 5
    assert not (settings_folder / "backups").exists()


async def test_create_needs_the_master(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
) -> None:
    """Only the master sends: no backup without it."""
    await _ready(hass, can_esp, freezer)
    client = await hass_ws_client(hass)
    with patch.object(
        CanCoordinator, "master", new_callable=PropertyMock, return_value=False
    ):
        response = await _send(
            client, hass, freezer, {"type": "settings/backup/create", "name": "x"}
        )
    assert response["error"]["code"] == "not_master"


async def test_compare_and_restore(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
    hass_admin_user: MockUser,
) -> None:
    """Changed settings are found, logged with their source and restored."""
    entry = await _ready(hass, can_esp, freezer)
    client = await hass_ws_client(hass)
    created = await _send(
        client, hass, freezer, {"type": "settings/backup/create", "name": "Good"}
    )
    backup_id = created["result"]["id"]

    # the control panel, Home Assistant and someone unknown change settings
    assert can_esp.can is not None
    can_esp.can.inject(heat_pump.panel_write(HEATING_CURVE, b"\x00\x41"))
    await run_bus(hass, freezer, 1)
    await call_with_bus(
        hass,
        freezer,
        hass.services.async_call(
            NUMBER_DOMAIN,
            SERVICE_SET_VALUE,
            {"entity_id": MAX_FLOW_ENTITY, ATTR_VALUE: 38},
            blocking=True,
            context=Context(user_id=hass_admin_user.id),
        ),
    )
    heat_pump.set_can(C, FLOW_DAY, b"\x01\x72")
    await run_bus(hass, freezer, 31)

    changes = _changes(entry).entries
    assert [(item["key"], item["source"]) for item in changes] == [
        ("heating_curve", "panel"),
        ("max_target_flow_temp", "home_assistant"),
        ("flow_temperature_day", "unknown"),
    ]
    assert changes[0]["old"] == 0.55
    assert changes[0]["new"] == 0.65
    assert changes[1]["user_id"] == hass_admin_user.id
    assert "by" not in changes[1]

    response = await _send(
        client, hass, freezer, {"type": "settings/compare", "backup_id": backup_id}
    )
    result = response["result"]
    assert result["same_device"]
    assert result["differences"] == []
    assert result["software"] == {"backup": "366-02 G", "current": "366-02 G"}
    rows = {row["key"]: row for row in result["rows"]}
    assert len(rows) == SETTINGS
    assert rows["heating_curve"] | {"group": "heating"} == {
        "key": "heating_curve",
        "group": "heating",
        "platform": "number",
        "unit": None,
        "main": False,
        "current": 0.65,
        "backup": 0.55,
        "status": "different",
        "selected": True,
    }
    assert rows["flow_temperature_day"]["selected"]
    assert rows["max_target_flow_temp"]["status"] == "different"
    assert not rows["max_target_flow_temp"]["selected"]
    assert rows["operating_mode"]["status"] == "same"
    different = sorted(key for key, row in rows.items() if row["status"] != "same")
    assert different == [
        "flow_temperature_day",
        "heating_curve",
        "max_target_flow_temp",
    ]

    await client.send_json_auto_id(
        {
            "type": f"{DOMAIN}/settings/apply",
            "backup_id": backup_id,
            "keys": ["max_target_flow_temp", "heating_curve", "flow_temperature_day"],
        }
    )
    await run_bus(hass, freezer, 6)
    assert (await client.receive_json())["success"]
    events = [(await client.receive_json())["event"] for _ in range(4)]
    assert events[:3] == [
        {"key": "max_target_flow_temp", "result": "ok"},
        {"key": "heating_curve", "result": "ok"},
        {"key": "flow_temperature_day", "result": "ok"},
    ]
    assert events[3]["done"]
    before = events[3]["before"]
    assert before["origin"] == "auto"
    assert before["name"] == "Good"
    assert heat_pump.can_registers[(C, HEATING_CURVE)] == b"\x00\x37"
    assert heat_pump.can_registers[(C, FLOW_DAY)] == b"\x01\x90"
    assert heat_pump.can_registers[(C, MAX_FLOW)] == b"\x01\xc2"
    restored = _changes(entry).entries[3:]
    assert {item["source"] for item in restored} == {"backup"}
    assert {item["backup"] for item in restored} == {"Good"}
    assert {item["user_id"] for item in restored} == {hass_admin_user.id}

    # the backup made before holds the changed values
    response = await _send(
        client,
        hass,
        freezer,
        {"type": "settings/backup/get", "backup_id": before["id"]},
    )
    assert response["result"]["values"]["heating_curve"]["state"] == 0.65


async def test_restore_reports_failures(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
) -> None:
    """A setting the heat pump does not take is reported; the others go on."""
    await _ready(hass, can_esp, freezer)
    client = await hass_ws_client(hass)
    created = await _send(
        client, hass, freezer, {"type": "settings/backup/create", "name": "A"}
    )
    backup_id = created["result"]["id"]
    heat_pump.set_can(C, HEATING_CURVE, b"\x00\x41")
    heat_pump.set_can(C, FLOW_DAY, b"\x01\x72")
    heat_pump.can_read_only.add((C, HEATING_CURVE))
    await run_bus(hass, freezer, 31)

    response = await _send(
        client,
        hass,
        freezer,
        {
            "type": "settings/apply",
            "backup_id": backup_id,
            "keys": ["heating_curve", "flow_temperature_day"],
        },
        seconds=8,
    )
    assert response["success"]
    events = [(await client.receive_json())["event"] for _ in range(3)]
    assert events[0] == {"key": "heating_curve", "result": "rejected", "actual": 0.65}
    assert events[1] == {"key": "flow_temperature_day", "result": "ok"}
    assert events[2]["done"]

    response = await _send(
        client,
        hass,
        freezer,
        {"type": "settings/apply", "backup_id": backup_id, "keys": ["nothing"]},
    )
    assert response["success"]
    assert (await client.receive_json())["event"] == {
        "error": "not_restorable",
        "missing": None,
    }


def _backup_file(**changes: Any) -> dict[str, Any]:
    values: dict[str, Any] = {
        "indoor_unit": {"state": "516", "raw": 4},
        "flow_temperature_day": {"state": 500.0, "raw": 5000},
        "heating_curve": {"state": 0.55, "raw": 55},
        "quiet": {"state": "loud", "raw": 9},
        "future_setting": {"state": 1.0, "raw": 1},
    }
    return {
        "format": BACKUP_FORMAT,
        "version": 1,
        "created": "2026-12-01T10:00:00+00:00",
        "name": "Other",
        "origin": "manual",
        "user": "someone",
        "device": {"integration": "2026.12.1", "indoor_unit": "141532"},
        "values": values,
        **changes,
    }


async def test_compare_foreign_backup(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    hass_admin_user: MockUser,
) -> None:
    """A backup of another heat pump is compared, but not restored."""
    await _ready(hass, can_esp, freezer)
    client = await hass_ws_client(hass)
    response = await _send(
        client,
        hass,
        freezer,
        {
            "type": "settings/backup/import",
            "name": "other.json",
            "content": json.dumps(_backup_file()),
        },
    )
    item = response["result"]
    assert item["origin"] == "import"
    assert item["name"] == "other.json"
    assert item["user"] == "someone"
    assert item["count"] == 5

    response = await _send(
        client, hass, freezer, {"type": "settings/compare", "backup_id": item["id"]}
    )
    result = response["result"]
    assert not result["same_device"]
    assert result["differences"] == [
        {"what": "indoor_unit", "backup": "516", "current": "308"},
        {"what": "option_indoor_unit", "backup": "141532", "current": None},
    ]
    rows = {row["key"]: row for row in result["rows"]}
    assert rows["indoor_unit"]["status"] == "different"
    assert rows["flow_temperature_day"]["status"] == "invalid"
    assert rows["flow_temperature_day"]["backup"] == 500.0
    assert rows["heating_curve"]["status"] == "same"
    assert rows["quiet"]["status"] == "invalid"
    assert rows["operating_mode"]["status"] == "absent"
    assert rows["future_setting"] == {
        "key": "future_setting",
        "group": "other",
        "platform": None,
        "unit": None,
        "main": False,
        "current": None,
        "backup": 1.0,
        "status": "unknown",
        "selected": False,
    }
    assert not any(row["selected"] for row in rows.values())

    response = await _send(
        client,
        hass,
        freezer,
        {"type": "settings/apply", "backup_id": item["id"], "keys": ["indoor_unit"]},
    )
    assert response["success"]
    assert (await client.receive_json())["event"]["error"] == "other_device"


@pytest.mark.parametrize(
    ("content", "code"),
    [
        ("not json", "invalid_file"),
        (json.dumps([1]), "invalid_file"),
        (json.dumps(_backup_file(format="other")), "invalid_file"),
        (json.dumps(_backup_file(version="1")), "invalid_file"),
        (json.dumps(_backup_file(version=2)), "unsupported_version"),
        (json.dumps(_backup_file(values=[])), "invalid_file"),
        (json.dumps(_backup_file(values={"a": {"raw": 1}})), "invalid_file"),
        (json.dumps(_backup_file(device=[])), "invalid_file"),
        (" " * (MAX_IMPORT_BYTES + 1), "too_large"),
    ],
)
async def test_import_errors(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    content: str,
    code: str,
) -> None:
    """A file that is no backup of this version is refused."""
    await setup_can(hass, can_esp)
    client = await hass_ws_client(hass)
    response = await _send(
        client,
        hass,
        freezer,
        {"type": "settings/backup/import", "name": "x", "content": content},
    )
    assert response["error"]["code"] == code


async def test_rename_delete_and_folder(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    settings_folder: Path,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """The list is the folder; unreadable files are left out."""
    folder = settings_folder / "backups"
    folder.mkdir()
    (folder / "20261201T100000Z.json").write_text(
        json.dumps(_backup_file()), encoding="utf-8"
    )
    (folder / "20261201T110000Z.json").write_text("{", encoding="utf-8")
    (folder / "notes.json").write_text("{}", encoding="utf-8")
    entry = await setup_can(hass, can_esp)
    backups = entry.runtime_data.backups
    assert [item["id"] for item in backups.summaries()] == ["20261201T100000Z"]
    assert "Backup 20261201T110000Z.json not readable" in caplog.text

    # two imports in the same second get their own ids
    content = json.dumps(_backup_file())
    first = await backups.async_import("a", content, None)
    second = await backups.async_import("b", content, None)
    assert second["id"] == f"{first['id']}-2"

    client = await hass_ws_client(hass)
    response = await _send(
        client,
        hass,
        freezer,
        {
            "type": "settings/backup/rename",
            "backup_id": "20261201T100000Z",
            "name": "Renamed",
        },
    )
    assert response["success"]
    stored = json.loads((folder / "20261201T100000Z.json").read_text("utf-8"))
    assert stored["name"] == "Renamed"
    response = await _send(
        client,
        hass,
        freezer,
        {"type": "settings/backup/delete", "backup_id": "20261201T100000Z"},
    )
    assert response["success"]
    assert not (folder / "20261201T100000Z.json").exists()
    for kind in ("get", "delete"):
        response = await _send(
            client,
            hass,
            freezer,
            {"type": f"settings/backup/{kind}", "backup_id": "20261201T100000Z"},
        )
        assert response["error"]["code"] == "not_found"
    response = await _send(
        client,
        hass,
        freezer,
        {"type": "settings/backup/rename", "backup_id": "nope", "name": "x"},
    )
    assert response["error"]["code"] == "not_found"
    response = await _send(
        client, hass, freezer, {"type": "settings/compare", "backup_id": "nope"}
    )
    assert response["error"]["code"] == "not_found"


async def test_without_can(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    uart_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
) -> None:
    """Without CAN there are no settings to back up and no change log."""
    entry = daikin_entry(hass, uart=uart_esp)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": f"{DOMAIN}/settings/backups/subscribe"})
    assert (await client.receive_json())["success"]
    assert (await client.receive_json())["event"] == {
        "backups": [],
        "can": False,
        "master": False,
        "settings": [],
    }
    response = await _send(
        client, hass, freezer, {"type": "settings/backup/create", "name": "x"}
    )
    assert response["error"]["code"] == "no_can"
    response = await _send(
        client, hass, freezer, {"type": "settings/changes/subscribe"}
    )
    assert response["error"]["code"] == "no_can"


async def test_not_loaded(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Without a loaded entry the commands answer with an error."""
    assert await async_setup_component(hass, DOMAIN, {})
    client = await hass_ws_client(hass)
    for message in (
        {"type": "settings/backups/subscribe"},
        {"type": "settings/backup/create", "name": "x"},
        {"type": "settings/backup/get", "backup_id": "x"},
        {"type": "settings/backup/import", "name": "x", "content": "{}"},
        {"type": "settings/backup/rename", "backup_id": "x", "name": "y"},
        {"type": "settings/backup/delete", "backup_id": "x"},
        {"type": "settings/compare", "backup_id": "x"},
        {"type": "settings/apply", "backup_id": "x", "keys": []},
        {"type": "settings/changes/subscribe"},
        {"type": "settings/changes", "before": 1},
    ):
        message["type"] = f"{DOMAIN}/{message['type']}"
        await client.send_json_auto_id(message)
        assert (await client.receive_json())["error"]["code"] == "not_loaded"


async def test_commands_need_an_admin(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_read_only_access_token: str,
) -> None:
    """Users who are no admins get no backups."""
    assert await async_setup_component(hass, DOMAIN, {})
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json_auto_id({"type": f"{DOMAIN}/settings/backups/subscribe"})
    assert (await client.receive_json())["error"]["code"] == "unauthorized"


async def test_change_log_pages_and_new_entries(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
    hass_admin_user: MockUser,
) -> None:
    """The panel gets the newest entries, then new ones that match its filter."""
    entry = await _ready(hass, can_esp, freezer)
    assert can_esp.can is not None
    for value in (0x41, 0x46, 0x4B):
        can_esp.can.inject(heat_pump.panel_write(HEATING_CURVE, bytes((0, value))))
        await run_bus(hass, freezer, 1)
    client = await hass_ws_client(hass)
    response = await _send(
        client,
        hass,
        freezer,
        {"type": "settings/changes/subscribe", "sources": ["panel"], "limit": 2},
    )
    assert response["success"]
    event = (await client.receive_json())["event"]
    assert [item["new"] for item in event["entries"]] == [0.75, 0.7]
    assert event["more"]
    assert event["users"][hass_admin_user.id] == hass_admin_user.name
    response = await _send(
        client,
        hass,
        freezer,
        {"type": "settings/changes", "before": event["entries"][-1]["id"]},
    )
    assert [item["new"] for item in response["result"]["entries"]] == [0.65]
    assert not response["result"]["more"]

    # a change from elsewhere does not match the filter, the panel does
    heat_pump.set_can(C, FLOW_DAY, b"\x01\x72")
    await run_bus(hass, freezer, 31)
    can_esp.can.inject(heat_pump.panel_write(HEATING_CURVE, b"\x00\x37"))
    await run_bus(hass, freezer, 1)
    assert (await client.receive_json())["event"]["new"]["new"] == 0.55
    page = _changes(entry).page(keys=["flow_temperature_day"])
    assert [item["source"] for item in page["entries"]] == ["unknown"]


async def test_change_sources_of_automations_and_raw_frames(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
) -> None:
    """An automation is named as the source; a raw write as the integration."""
    entry = await _ready(hass, can_esp, freezer)
    # an automation run writes its state and calls services in one context
    context = Context()
    hass.states.async_set("automation.flow", "on", context=context)
    await call_with_bus(
        hass,
        freezer,
        hass.services.async_call(
            NUMBER_DOMAIN,
            SERVICE_SET_VALUE,
            {"entity_id": MAX_FLOW_ENTITY, ATTR_VALUE: 36},
            blocking=True,
            context=context,
        ),
    )
    [change] = _changes(entry).entries
    assert change["source"] == "home_assistant"
    assert change["by"] == "automation.flow"
    assert "user_id" not in change

    await call_with_bus(
        hass,
        freezer,
        hass.services.async_call(
            DOMAIN,
            "send_raw_can",
            {"data": "30 00 FA 01 0E 00 41"},
            blocking=True,
            return_response=True,
        ),
    )
    await run_bus(hass, freezer, 31)
    change = _changes(entry).entries[-1]
    assert change["key"] == "heating_curve"
    assert change["source"] == "integration"
    assert change["reason"] == "raw"


async def test_change_log_across_restarts(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
    settings_folder: Path,
) -> None:
    """A change while Home Assistant was off is logged as such after the start."""
    entry = await _ready(hass, can_esp, freezer)
    assert _changes(entry).entries == []
    assert await hass.config_entries.async_unload(entry.entry_id)
    stored = json.loads((settings_folder / "changes.json").read_text("utf-8"))
    assert stored["last"]["heating_curve"] == 0.55
    assert stored["entries"] == []

    heat_pump.set_can(C, HEATING_CURVE, b"\x00\x41")
    assert await hass.config_entries.async_setup(entry.entry_id)
    await run_bus(hass, freezer, FULL_POLL)
    [change] = _changes(entry).entries
    assert change["source"] == "offline"
    assert change["old"] == 0.55

    # after a reconnect a change is no longer one while Home Assistant was off
    heat_pump.set_can(C, HEATING_CURVE, b"\x00\x46")
    await run_bus(hass, freezer, 31)
    assert _changes(entry).entries[-1]["source"] == "unknown"
    # saved 10 s after a change
    await run_bus(hass, freezer, 11)
    stored = json.loads((settings_folder / "changes.json").read_text("utf-8"))
    assert len(stored["entries"]) == 2


async def test_change_log_file_errors(
    hass: HomeAssistant,
    settings_folder: Path,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """A broken file gives an empty log; a failed write is logged."""
    path = settings_folder / "changes.json"
    path.write_text("[1, 2]", encoding="utf-8")
    log = ChangeLog(hass)
    await log.async_load()
    assert log.entries == []
    path.write_text("{", encoding="utf-8")
    await log.async_load()
    assert "Change log" in caplog.text
    path.write_text(
        json.dumps({"entries": [{"id": 1}, 2], "last": None}), encoding="utf-8"
    )
    await log.async_load()
    assert log.entries == [{"id": 1}]
    assert log.last == {}
    log.observe("heating_curve", 0.55, UNKNOWN)
    with patch(
        "custom_components.daikin_heat_pump_control.settings._save",
        side_effect=OSError("disk full"),
    ):
        await log.async_save()
    assert "not written: disk full" in caplog.text

    # closed: a change is kept in memory, no save is scheduled
    await log.async_close()
    log.observe("heating_curve", 0.65, UNKNOWN)
    assert log.entries[-1]["new"] == 0.65
    assert log._save_later is None
