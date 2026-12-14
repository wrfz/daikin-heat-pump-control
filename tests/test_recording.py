"""Tests for the long recordings of the bus traffic."""

from datetime import timedelta
from functools import partial
import gzip
import json
from pathlib import Path
from typing import Any
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
import pytest
from pytest_homeassistant.common import async_fire_time_changed
from pytest_homeassistant.typing import ClientSessionGenerator, WebSocketGenerator

from custom_components.daikin_heat_pump_control import recording
from custom_components.daikin_heat_pump_control.recording import Recordings
from custom_components.daikin_heat_pump_control.uart.survey import RegisterSurvey
from homeassistant.const import EVENT_HOMEASSISTANT_STOP
from homeassistant.core import HomeAssistant

from helpers import ENTRY_ID, daikin_entry, run_bus
from sim.esp import SimulatedEsp
from sim.heat_pump import HeatPump
from sim.indoor import ERGA_0X62, i_frame

PREFIX = "daikin_heat_pump_control/debug"
STORE = f"daikin_heat_pump_control.{ENTRY_ID}.recordings"
SURVEYED = (0x00, 0x10, 0x60, 0x61)
OPTIONS = {"outdoor_unit": "RRLQ008CAV3", "uart_protocol": "i"}
MB = 1024 * 1024
TOTAL = 32 * 1024 * MB
# Free bytes of the disk the tests report; a test may lower it.
DISK = {"free": 10 * 1024 * MB}


@pytest.fixture(autouse=True)
def folder(tmp_path: Path) -> Any:
    """Keep the recordings in a temporary folder; survey a few registers."""
    DISK["free"] = 10 * 1024 * MB
    with (
        patch.object(recording, "recordings_dir", return_value=tmp_path),
        patch.object(
            recording, "_disk_usage", side_effect=lambda _: (DISK["free"], TOTAL)
        ),
        patch(
            "custom_components.daikin_heat_pump_control.uart_coordinator.RegisterSurvey",
            partial(RegisterSurvey, registers=SURVEYED),
        ),
    ):
        yield tmp_path


async def _setup(hass: HomeAssistant, **kwargs: Any) -> Any:
    entry = daikin_entry(hass, **kwargs)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def _recordings(entry: Any) -> Recordings:
    recordings = entry.runtime_data.recordings
    assert recordings is not None
    return recordings


async def _ws(
    client: Any, message: dict[str, Any], events: list[Any] | None = None
) -> dict[str, Any]:
    """Send a command and return its result; events in between go to `events`."""
    await client.send_json_auto_id(message)
    while (response := await client.receive_json())["type"] != "result":
        if events is not None:
            events.append(response["event"])
    return dict(response)


def _read(path: Path) -> dict[str, Any]:
    with gzip.open(path, "rt", encoding="utf-8") as file:
        data: dict[str, Any] = json.load(file)
    return data


def _item(recording_id: str, **fields: Any) -> dict[str, Any]:
    return {
        "id": recording_id,
        "started": "2026-11-30T10:00:00+00:00",
        "ends": "2026-11-30T11:00:00+00:00",
        "minutes": 60,
        "buses": ["can"],
        "lines": 3,
        "ended": "2026-11-30T11:00:00+00:00",
        "reason": "done",
        "size": 10,
        **fields,
    }


async def test_record_and_stop(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    both_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    folder: Path,
) -> None:
    """A recording surveys the registers, takes both buses and is kept as file."""
    entry = await _setup(
        hass,
        can=both_esp,
        uart=both_esp,
        options={**OPTIONS, "indoor_unit": "141532"},
    )
    await run_bus(hass, freezer, 1, step=0.1)
    client = await hass_ws_client(hass)
    response = await _ws(client, {"type": f"{PREFIX}/recordings/subscribe"})
    assert response["success"]
    state = (await client.receive_json())["event"]
    assert state == {
        "active": None,
        "recordings": [],
        "disk": {
            "free": 10 * 1024 * MB,
            "total": TOTAL,
            "recordings": 0,
            "min_free": 100 * MB,
        },
    }
    events: list[Any] = []

    assert (await _ws(client, {"type": f"{PREFIX}/recording/start", "minutes": 120}))[
        "success"
    ]
    recordings = _recordings(entry)
    active = recordings.state()["active"]
    assert active["minutes"] == 120
    assert active["survey"] == {"progress": 0, "total": 256}
    await run_bus(hass, freezer, 4, step=0.1)
    await hass.async_block_till_done()
    active = recordings.state()["active"]
    assert active["survey"] is None
    assert active["lines"] > 0
    await run_bus(hass, freezer, 12, step=0.2)
    assert (await _ws(client, {"type": f"{PREFIX}/recording/start", "minutes": 60}))[
        "error"
    ]["code"] == "active"
    lines = recordings.state()["active"]["lines"]

    assert (await _ws(client, {"type": f"{PREFIX}/recording/stop"}, events))["success"]
    state = recordings.state()
    assert state["active"] is None
    [item] = state["recordings"]
    assert item["reason"] == "stopped"
    assert item["lines"] >= lines
    assert item["buses"] == ["can", "uart"]
    assert item["master"] is True
    data = _read(folder / f"{item['id']}.json.gz")
    assert data["master"] is True
    assert data["format"] == "daikin_heat_pump_control.debug_log"
    assert data["recording"] == {
        "started": item["started"],
        "minutes": 120,
        "goals_wanted": [],
        # Every register that answered is polled anyway.
        "extra": {"registers": [], "interval_s": 60},
    }
    assert data["device"]["indoor_unit"] == "141532"
    assert list(data["device"]["survey"]["registers"]) == ["00", "10", "60", "61"]
    assert len(data["lines"]) == item["lines"]
    assert {line["bus"] for line in data["lines"]} == {"can", "uart"}
    assert any(
        line.get("event", {}).get("kind") == "survey_answer" for line in data["lines"]
    )
    assert not list(folder.glob("*.part"))

    # The state of the list reaches the panel without waiting.
    await _ws(client, {"type": f"{PREFIX}/recording/stop"}, events)
    assert events[-1]["recordings"][0]["id"] == item["id"]
    # Stopping without a recording does nothing.
    await recordings.async_stop()


async def test_recording_ends_after_its_time(
    hass: HomeAssistant, can_esp: SimulatedEsp, freezer: FrozenDateTimeFactory
) -> None:
    """Without UART there is no survey; the recording ends after its time."""
    entry = await _setup(hass, can=can_esp)
    recordings = _recordings(entry)
    await run_bus(hass, freezer, 1)
    await recordings.async_start(1)
    assert recordings.state()["active"]["survey"] is None
    assert recordings.state()["active"]["master"] is True
    # An unknown status (e.g. right after a reconnect) keeps the master.
    with patch(
        "custom_components.daikin_heat_pump_control.recording.master_status",
        return_value={"master": None, "clients": 0},
    ):
        await run_bus(hass, freezer, 1)
    assert recordings.state()["active"]["master"] is True
    with patch(
        "custom_components.daikin_heat_pump_control.recording.master_status",
        return_value={"master": False, "clients": 2},
    ):
        await run_bus(hass, freezer, 11)
    assert recordings.state()["active"]["master"] is False
    freezer.tick(timedelta(minutes=1))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    [item] = recordings.state()["recordings"]
    assert item["reason"] == "done"
    assert item["lines"] > 0
    assert item["master"] is False


async def test_recording_without_new_survey(
    hass: HomeAssistant, uart_esp: SimulatedEsp, freezer: FrozenDateTimeFactory
) -> None:
    """A survey that cannot start leaves the stored one in the head."""
    entry = await _setup(hass, uart=uart_esp, options=OPTIONS)
    await run_bus(hass, freezer, 1, step=0.1)
    uart = entry.runtime_data.uart
    uart.async_start_survey(lambda _message: None)
    recordings = _recordings(entry)
    await recordings.async_start(300)
    assert recordings.state()["active"]["survey"] is None
    uart.async_cancel_survey()
    await recordings.async_stop()
    [item] = recordings.state()["recordings"]
    data = _read(recordings.file(item["id"]))
    assert data["device"]["survey"] is None


async def test_stop_during_survey(
    hass: HomeAssistant, uart_esp: SimulatedEsp, freezer: FrozenDateTimeFactory
) -> None:
    """Stopping during the survey ends it; the head is still written."""
    entry = await _setup(hass, uart=uart_esp, options=OPTIONS)
    await run_bus(hass, freezer, 1, step=0.1)
    recordings = _recordings(entry)
    await recordings.async_start(60)
    await run_bus(hass, freezer, 0.3, step=0.1)
    await recordings.async_stop()
    assert entry.runtime_data.uart.survey is None
    [item] = recordings.state()["recordings"]
    data = _read(recordings.file(item["id"]))
    assert data["device"]["outdoor_unit"] == "RRLQ008CAV3"


async def test_disk_space(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """A recording needs 100 MB free to start and ends below that."""
    entry = await _setup(hass, can=can_esp)
    recordings = _recordings(entry)
    client = await hass_ws_client(hass)
    start = {"type": f"{PREFIX}/recording/start", "minutes": 60}
    DISK["free"] = 99 * MB
    assert (await _ws(client, start))["error"]["code"] == "disk_full"
    assert recordings.active is None
    assert recordings.state()["disk"]["free"] == 99 * MB

    DISK["free"] = 100 * MB
    assert (await _ws(client, start))["success"]
    await run_bus(hass, freezer, 12)
    assert recordings.active is not None
    assert recordings.state()["disk"]["recordings"] > 0
    DISK["free"] = 80 * MB
    await run_bus(hass, freezer, 12)
    await hass.async_block_till_done()
    assert recordings.active is None
    [item] = recordings.state()["recordings"]
    assert item["reason"] == "disk_full"
    assert item["lines"] > 0
    assert recordings.state()["disk"]["recordings"] == item["size"]
    assert "less than 100 MB free" in caplog.text


async def test_count_and_delete(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    hass_storage: dict[str, Any],
    can_esp: SimulatedEsp,
    folder: Path,
) -> None:
    """Any number of recordings; deleting one removes its file."""
    ids = [f"202611{day:02d}T100000Z" for day in range(1, 6)]
    hass_storage[STORE] = {
        "version": 1,
        "key": STORE,
        "data": {"items": [_item(recording_id) for recording_id in ids]},
    }
    for recording_id in ids:
        (folder / f"{recording_id}.json.gz").write_bytes(b"x")
    entry = await _setup(hass, can=can_esp)
    client = await hass_ws_client(hass)
    start = {"type": f"{PREFIX}/recording/start", "minutes": 60}
    assert (await _ws(client, {**start, "minutes": 3}))["error"][
        "code"
    ] == "invalid_format"
    with pytest.raises(recording.RecordingError, match="minutes"):
        await _recordings(entry).async_start(3)
    # no limit on the number of recordings
    assert (await _ws(client, start))["success"]
    delete = {"type": f"{PREFIX}/recording/delete"}
    active = _recordings(entry).state()["active"]["id"]
    response = await _ws(client, {**delete, "recording_id": active})
    assert response["error"]["code"] == "active"
    await _recordings(entry).async_stop()
    assert len(_recordings(entry).state()["recordings"]) == 6

    response = await _ws(client, {**delete, "recording_id": "nope"})
    assert response["error"]["code"] == "not_found"
    assert (await _ws(client, {**delete, "recording_id": ids[0]}))["success"]
    assert not (folder / f"{ids[0]}.json.gz").exists()
    assert len(_recordings(entry).state()["recordings"]) == 5


async def test_restart_and_unload_end_the_recording(
    hass: HomeAssistant, can_esp: SimulatedEsp
) -> None:
    """Unloading the entry or stopping Home Assistant ends a recording."""
    entry = await _setup(hass, can=can_esp)
    await _recordings(entry).async_start(60)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    recordings = _recordings(entry)
    assert [item["reason"] for item in recordings.state()["recordings"]] == ["restart"]
    with patch.object(
        recording.dt_util,
        "utcnow",
        return_value=recording.dt_util.utcnow() + timedelta(seconds=5),
    ):
        await recordings.async_start(60)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STOP)
    await hass.async_block_till_done()
    assert [item["reason"] for item in recordings.state()["recordings"]] == [
        "restart",
        "restart",
    ]


async def test_recover_and_remove(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    can_esp: SimulatedEsp,
    folder: Path,
) -> None:
    """Part files left behind are finished; removing the entry removes the files."""
    hass_storage[STORE] = {
        "version": 1,
        "key": STORE,
        "data": {
            "items": [
                _item("20261101T100000Z", ended=None, reason=None, size=None),
                _item("20261102T100000Z", ended=None, reason=None, size=None),
                _item("20261103T100000Z", ended=None, reason=None, size=None),
                "garbage",
            ]
        },
    }
    head = recording._head(
        {"outdoor_unit": "x"}, recording.dt_util.utcnow(), {"minutes": 1}
    )
    (folder / "20261101T100000Z.part").write_text(head + '\n{"bus":"can"}')
    (folder / "20261103T100000Z.part").write_text("")
    entry = await _setup(hass, can=can_esp)
    [item] = _recordings(entry).state()["recordings"]
    assert item["id"] == "20261101T100000Z"
    assert item["reason"] == "interrupted"
    assert _read(folder / "20261101T100000Z.json.gz")["lines"] == [{"bus": "can"}]
    assert not list(folder.glob("*.part"))

    assert await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert not list(folder.iterdir())
    assert STORE not in hass_storage


async def test_download(
    hass: HomeAssistant,
    hass_client: ClientSessionGenerator,
    hass_read_only_access_token: str,
    can_esp: SimulatedEsp,
    folder: Path,
) -> None:
    """Admins download finished recordings."""
    entry = await _setup(hass, can=can_esp)
    recordings = _recordings(entry)
    client = await hass_client()
    url = "/api/daikin_heat_pump_control/recordings/{}"
    assert (await client.get(url.format("20261101T100000Z"))).status == 404
    assert (await client.get(url.format("secrets"))).status == 404

    await recordings.async_start(60)
    active = recordings.state()["active"]["id"]
    assert (await client.get(url.format(active))).status == 409
    await recordings.async_stop()
    response = await client.get(url.format(active))
    assert response.status == 200
    assert response.headers["Content-Disposition"] == (
        f'attachment; filename="daikin-recording-{active}.json.gz"'
    )
    # a recording starts with the state of the integration
    lines = json.loads(gzip.decompress(await response.read()))["lines"]
    assert lines
    assert {line["dir"] for line in lines} == {"state"}

    reader = await hass_client(hass_read_only_access_token)
    assert (await reader.get(url.format(active))).status == 401

    recordings.file(active).unlink()
    assert (await client.get(url.format(active))).status == 404
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert (await client.get(url.format(active))).status == 404


async def test_websocket_not_loaded(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, can_esp: SimulatedEsp
) -> None:
    """The commands need a loaded entry."""
    entry = await _setup(hass, can=can_esp)
    assert await hass.config_entries.async_unload(entry.entry_id)
    client = await hass_ws_client(hass)
    for message in (
        {"type": f"{PREFIX}/recordings/subscribe"},
        {"type": f"{PREFIX}/recording/start", "minutes": 60},
        {"type": f"{PREFIX}/recording/stop"},
        {"type": f"{PREFIX}/recording/delete", "recording_id": "x"},
    ):
        assert (await _ws(client, message))["error"]["code"] == "not_loaded"


async def test_record_with_goals(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    folder: Path,
) -> None:
    """A recording with all goals ends after hot water, heating and defrost."""
    entry = await _setup(hass, can=can_esp)
    recordings = _recordings(entry)
    can = entry.runtime_data.can
    states: dict[str, Any] = {
        "mode_of_operating": "standby",
        "status_kompressor": False,
        "temperature_outside": 2.0,
    }
    client = await hass_ws_client(hass)
    with patch.object(type(can), "state", lambda _self, key: states.get(key)):
        start = {
            "type": f"{PREFIX}/recording/start",
            "minutes": 24 * 60,
            "goals": ["defrost", "heating", "hot_water"],
        }
        assert (await _ws(client, start))["success"]
        active = recordings.state()["active"]
        assert active["goals_wanted"] == ["hot_water", "heating", "defrost"]
        assert active["minutes"] == 24 * 60

        async def phase(mode: str, compressor: bool, minutes: float) -> None:
            states["mode_of_operating"] = mode
            states["status_kompressor"] = compressor
            for _ in range(round(minutes * 6)):
                freezer.tick(timedelta(seconds=10))
                async_fire_time_changed(hass)
                await hass.async_block_till_done()

        await phase("standby", False, 1)
        await phase("hot_water", True, 10)
        await phase("heating", True, 31)
        goals = recordings.state()["active"]["goals"]
        assert goals["hot_water"] == "done"
        assert goals["heating"] == "done"
        assert goals["defrost"] == "open"
        assert recordings.state()["active"]["contents"]["hot_water"] == 1
        await phase("defrosting", True, 5)
        await phase("heating", True, 1)
        assert recordings.state()["active"]["goals"]["complete"] is True
        await phase("heating", True, 20)

    assert recordings.state()["active"] is None
    [item] = recordings.state()["recordings"]
    assert item["reason"] == "complete"
    assert item["goals"]["defrost"] == "done"
    data = _read(folder / f"{item['id']}.json.gz")
    assert data["recording"]["goals_wanted"] == ["hot_water", "heating", "defrost"]
    assert data["goals"]["heating"] == "done"
    contents = item["contents"]
    assert contents["hot_water"] == 1
    assert 9 <= contents["hot_water_minutes"] <= 10
    assert 51 <= contents["heating_minutes"] <= 52
    assert contents["defrost"] == 1
    assert 4 <= contents["defrost_minutes"] <= 5
    assert data["contents"] == contents


async def test_maximum_time_ends_open_goals(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
) -> None:
    """The maximum time ends a recording whose goals are still open."""
    entry = await _setup(hass, can=can_esp)
    recordings = _recordings(entry)
    can = entry.runtime_data.can
    states: dict[str, Any] = {
        "mode_of_operating": "heating",
        "status_kompressor": True,
        "temperature_outside": 2.0,
    }
    client = await hass_ws_client(hass)
    bad = {"type": f"{PREFIX}/recording/start", "minutes": 60, "goals": ["x"]}
    assert not (await _ws(client, bad))["success"]
    with patch.object(type(can), "state", lambda _self, key: states.get(key)):
        start = {
            "type": f"{PREFIX}/recording/start",
            "minutes": 60,
            "goals": ["defrost"],
        }
        assert (await _ws(client, start))["success"]
        assert set(recordings.state()["active"]["goals"]) == {
            "defrost",
            "outdoor",
            "complete",
        }
        for _ in range(61 * 6):
            freezer.tick(timedelta(seconds=10))
            async_fire_time_changed(hass)
            await hass.async_block_till_done()
    assert recordings.state()["active"] is None
    [item] = recordings.state()["recordings"]
    assert item["reason"] == "done"
    assert item["goals_wanted"] == ["defrost"]
    assert item["goals"] == {"defrost": "open", "outdoor": 2.0, "complete": False}


async def test_extra_registers(
    hass: HomeAssistant,
    both_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
    folder: Path,
) -> None:
    """Registers that answered in the survey and are not polled run once a minute."""
    heat_pump.set_uart_frame(ERGA_0X62)
    heat_pump.set_uart_frame(i_frame(0x63, bytes((1, 2, 3))))
    with patch(
        "custom_components.daikin_heat_pump_control.uart_coordinator.RegisterSurvey",
        partial(RegisterSurvey, registers=(0x60, 0x61, 0x62, 0x63, 0x64)),
    ):
        # 0x62 is in the protocol for this unit but not confirmed.
        entry = await _setup(
            hass,
            can=both_esp,
            uart=both_esp,
            options={**OPTIONS, "outdoor_unit": "RRLQ004CAV3"},
        )
        await run_bus(hass, freezer, 1, step=0.1)
        recordings = _recordings(entry)
        await recordings.async_start(10)
        await run_bus(hass, freezer, 6, step=0.1)
    uart = entry.runtime_data.uart
    assert uart is not None
    assert uart.extra == [0x62, 0x63]
    active = recordings.state()["active"]
    assert active["extra"] == {"registers": ["62", "63"], "interval_s": 60}
    heat_pump.uart_requests.clear()
    await run_bus(hass, freezer, 125, step=0.5)
    requests = heat_pump.uart_requests
    assert 2 <= requests.count(0x62) <= 3
    assert 2 <= requests.count(0x63) <= 3
    assert requests.count(0x60) > 15
    assert hass.states.get("sensor.daikin_uart_flow_rate") is None

    await recordings.async_stop()
    assert uart.extra == []
    assert uart.scheduler.extra == []
    heat_pump.uart_requests.clear()
    await run_bus(hass, freezer, 70, step=0.5)
    assert 0x62 not in heat_pump.uart_requests
    [item] = recordings.state()["recordings"]
    data = _read(folder / f"{item['id']}.json.gz")
    assert data["recording"]["extra"] == {"registers": ["62", "63"], "interval_s": 60}
    frames = [
        line
        for line in data["lines"]
        if line["bus"] == "uart"
        and line["dir"] == "rx"
        and line.get("data", "").startswith("40 62")
        and "event" not in line
    ]
    assert frames
    flow = next(value for value in frames[0]["values"] if value["key"] == "flow_rate")
    assert flow["unconfirmed"] is True
    unknown = [
        line
        for line in data["lines"]
        if line.get("data", "").startswith("40 63")
        and line.get("event", {}).get("kind") == "unknown"
    ]
    assert unknown


async def test_extra_registers_skipped(
    hass: HomeAssistant, can_esp: SimulatedEsp, freezer: FrozenDateTimeFactory
) -> None:
    """Without UART or without a survey there are no extra registers."""
    entry = await _setup(hass, can=can_esp)
    recordings = _recordings(entry)
    await recordings.async_start(1)
    assert recordings.state()["active"]["extra"] == {
        "registers": [],
        "skipped": "no_uart",
    }
    await recordings.async_stop()
