"""Tests for the data store of the debug panel."""

import gzip
import json
import math
from pathlib import Path
import time
from typing import Any
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
import pytest
from pytest_homeassistant.typing import ClientSessionGenerator, WebSocketGenerator

from custom_components.daikin_heat_pump_control import debug_store
from custom_components.daikin_heat_pump_control.debug_store import (
    BINARY,
    HOUR_MS,
    NUMBER,
    TEXT,
    DebugStore,
    Series,
    Values,
    parse_value,
    value_group,
)
from custom_components.daikin_heat_pump_control.debug_values import supported_values
from homeassistant.core import HomeAssistant

from helpers import daikin_entry, run_bus
from sim.esp import SimulatedEsp

PREFIX = "daikin_heat_pump_control/debug"
DEBUG = {"show_debug_panel": True}


@pytest.fixture(autouse=True)
def file(tmp_path: Path) -> Any:
    """Keep the lines in a temporary file."""
    path = tmp_path / "debug" / "lines.jsonl"
    with patch.object(debug_store, "store_file", return_value=path):
        yield path


async def _setup(hass: HomeAssistant, **kwargs: Any) -> Any:
    entry = daikin_entry(hass, **kwargs)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def _store(entry: Any) -> DebugStore:
    store = entry.runtime_data.debug_store
    assert store is not None
    return store


async def _ws(client: Any, message: dict[str, Any]) -> dict[str, Any]:
    await client.send_json_auto_id(message)
    while (response := await client.receive_json())["type"] != "result":
        pass
    return dict(response)


def _line(at: int, bus: str = "can", **values: str) -> dict[str, Any]:
    return {
        "bus": bus,
        "dir": "rx",
        "time": at,
        "esp": at,
        "values": [
            {"key": key, "name": f"name.{key}", "value": value}
            for key, value in values.items()
        ],
    }


def test_parse_value() -> None:
    """Numbers with unit, on/off and texts; '—' is unknown."""
    assert parse_value("30.0 °C") == (NUMBER, 30.0, "°C")
    assert parse_value("-2") == (NUMBER, -2.0, "")
    assert parse_value("5757 h") == (NUMBER, 5757.0, "h")
    assert parse_value("on") == (BINARY, "on", None)
    assert parse_value("heating") == (TEXT, "heating", None)
    assert parse_value("366-02 G") == (TEXT, "366-02 G", None)
    assert parse_value("—") == (None, None, None)


def test_values_keep_changes_per_bus() -> None:
    """Only changes are kept; CAN and UART apart; a wrong kind is unknown."""
    values = Values()
    assert values.add_lines([_line(0, tv="—")]) is False
    assert values.add_lines([_line(1, tv="30.0 °C"), _line(1, "uart", tv="30.2 °C")])
    assert values.add_lines([_line(2, tv="30.0 °C"), _line(3, tv="31.0 °C")]) is False
    values.add_lines([_line(4, tv="—"), _line(5, tv="off")])
    tv = values.series["can.tv"]
    assert tv.kind == NUMBER
    assert tv.unit == "°C"
    assert tv.name == "name.tv"
    assert list(tv.times) == [1, 3, 4]
    assert [tv.value(i) for i in range(len(tv))] == [30.0, 31.0, None]
    assert values.series["uart.tv"].value(0) == 30.2


@pytest.mark.parametrize(
    ("bus", "key", "group"),
    [
        ("can", "tv", "dashboard"),
        ("uart", "tv", "dashboard"),
        ("can", "operating_mode", "dashboard"),
        ("can", "mode_of_operating", "dashboard"),
        ("uart", "mode_of_operating", "dashboard"),
        ("can", "dhw_run", "measurement"),
        ("uart", "outdoor_fans", "equipment"),
        ("uart", "outdoor_4_way_valves", "equipment"),
        ("uart", "indoor_units_connected", "equipment"),
        ("uart", "4_way_valve", "dashboard"),
        ("can", "building_insulation", "setting"),
        ("uart", "building_insulation", "measurement"),
        ("can", "unknown", "measurement"),
    ],
)
def test_value_group(bus: str, key: str, group: str) -> None:
    """The value list groups dashboard values, settings and the other values."""
    assert value_group(bus, key) == group


def test_series_window_and_trim() -> None:
    """The value in force at the start comes first; numbers keep their peaks."""
    series = Series(id="can.tv", bus="can", key="tv", name="", kind=NUMBER, unit="°C")
    for at in range(1000):
        series.add(at, 50.0 if at == 500 else float(at % 7))
    window = series.window(100, 999, 40)
    assert window[0] == [100, float(100 % 7)]
    assert len(window) < 120
    assert [500, 50.0] in window
    assert window[-1] == [999, float(999 % 7)]
    # few points: all of them
    assert len(series.window(990, 999, 40)) == 10
    series.trim(500)
    assert series.times[0] == 500
    text = Series(id="can.m", bus="can", key="m", name="", kind=TEXT, unit=None)
    for at, state in enumerate(["heating", "defrosting", "heating"] * 100):
        text.add(at, state)
    assert len(text.window(0, 299, 8)) == len(text)
    unknown = Series(id="can.x", bus="can", key="x", name="", kind=NUMBER, unit="")
    for at in range(100):
        unknown.add(at, None if at == 50 else float(at))
    assert [50, None] in unknown.window(0, 99, 8)
    assert math.isnan(unknown.numbers[50])


async def test_store_takes_lines_and_serves_them(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    hass_ws_client: WebSocketGenerator,
    file: Path,
) -> None:
    """With the debug panel on, every line goes to the store without a panel."""
    entry = await _setup(hass, can=can_esp, options=DEBUG)
    store = _store(entry)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": f"{PREFIX}/store/subscribe"})
    assert (await client.receive_json())["success"]
    first = (await client.receive_json())["event"]
    assert first["source"] == "live"
    await run_bus(hass, freezer, 40)
    # the list comes again whenever new values appear
    assert (await client.receive_json())["event"]["values"]
    keys = store.keys()
    tv = next(value for value in keys["values"] if value["id"] == "can.tv")
    assert tv == {
        "id": "can.tv",
        "bus": "can",
        "key": "tv",
        "name": tv["name"],
        "kind": NUMBER,
        "unit": "°C",
        "group": "dashboard",
    }
    assert tv["name"].endswith(".tv.name")
    assert keys["lines"] > 0
    assert keys["first"] <= keys["last"]

    result = await _ws(client, {"type": f"{PREFIX}/series/get", "ids": ["can.tv", "x"]})
    assert result["success"]
    points = result["result"]["series"]["can.tv"]
    assert points
    assert set(result["result"]["series"]) == {"can.tv"}

    # pages of lines, newest first in pages, oldest first within a page
    page = (await _ws(client, {"type": f"{PREFIX}/lines", "limit": 5}))["result"]
    assert len(page["lines"]) == 5
    assert page["more_before"]
    times = [line["time"] for line in page["lines"]]
    assert times == sorted(times)
    before = (
        await _ws(client, {"type": f"{PREFIX}/lines", "limit": 5, "before": times[0]})
    )["result"]
    assert all(line["time"] < times[0] for line in before["lines"])
    after = (
        await _ws(
            client, {"type": f"{PREFIX}/lines", "after": before["lines"][-1]["time"]}
        )
    )["result"]
    assert after["lines"][0]["time"] > before["lines"][-1]["time"]
    found = (
        await _ws(client, {"type": f"{PREFIX}/lines", "text": "TV", "limit": 1000})
    )["result"]
    assert found["lines"]
    assert all("tv" in json.dumps(line).lower() for line in found["lines"])

    await store.async_flush()
    assert file.read_text(encoding="utf-8").count("\n") == store.keys()["lines"]

    # the values the integration computed come as lines of their own
    ids = {value["id"]: value for value in store.keys()["values"]}
    # values the device offers without data: a disabled entity is marked
    supported = {value["id"]: value for value in store.keys()["supported"]}
    assert supported["can.t_room"]["disabled"] is True
    assert supported["can.t_room"]["name"].endswith(".sensor.t_room.name")
    assert not set(supported) & set(ids)
    assert ids["can.system_diagnosis"]["kind"] == TEXT
    assert ids["can.system_diagnosis"]["group"] == "dashboard"
    assert ids["can.temperature_spread"]["unit"] == "K"
    assert ids["can.thermal_power"]["unit"] == "kW"
    computed = (
        await _ws(client, {"type": f"{PREFIX}/lines", "text": "calc", "limit": 1000})
    )["result"]["lines"]
    calc = [line for line in computed if line["dir"] == "calc"]
    assert calc
    assert all("data" not in line for line in calc)
    assert any(
        value["key"] == "system_diagnosis" and value["value"] == "ok"
        for line in calc
        for value in line["values"]
    )
    without = (
        await _ws(client, {"type": f"{PREFIX}/lines", "calc": False, "limit": 1000})
    )["result"]["lines"]
    assert without
    assert all(line["dir"] != "calc" for line in without)

    assert (await _ws(client, {"type": f"{PREFIX}/store/clear"}))["success"]
    assert store.keys()["values"] == []
    assert file.read_bytes() == b""
    cleared = (await _ws(client, {"type": f"{PREFIX}/lines"}))["result"]
    assert cleared["lines"] == []


async def test_store_outlasts_a_reload(
    hass: HomeAssistant, can_esp: SimulatedEsp, freezer: FrozenDateTimeFactory
) -> None:
    """After a reload the store is read back from its file."""
    entry = await _setup(hass, can=can_esp, options=DEBUG)
    await run_bus(hass, freezer, 40)
    keys = _store(entry).keys()
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    again = _store(entry).keys()
    assert again["values"] == keys["values"]
    assert again["lines"] == keys["lines"]


async def test_store_trims_old_lines(
    hass: HomeAssistant, can_esp: SimulatedEsp, freezer: FrozenDateTimeFactory
) -> None:
    """Lines older than a day fall away, in whole blocks of the index."""
    step = 50
    with patch.object(debug_store, "INDEX_STEP", step):
        entry = await _setup(hass, can=can_esp, options=DEBUG)
        store = _store(entry)
        await run_bus(hass, freezer, 60)
        lines = store.keys()["lines"]
        assert lines > 4 * step
        last = store.keys()["last"]
        await store.async_trim(last)
        keys = store.keys()
        # the block with the newest lines stays whole
        assert 0 < keys["lines"] <= step
        assert keys["lines"] == lines - (lines - 1) // step * step
        page = await store.async_lines(limit=1000)
        assert len(page["lines"]) == keys["lines"]
        assert page["lines"][0]["time"] == keys["first"]
        assert len(store.values.series["can.tv"]) == 1


async def test_store_reads_back_only_a_day(
    hass: HomeAssistant, can_esp: SimulatedEsp, file: Path
) -> None:
    """Lines older than a day and broken lines are dropped from the file."""
    now = round(time.time() * 1000)
    file.parent.mkdir(parents=True)
    file.write_text(
        "\n".join(
            [
                json.dumps(_line(now - 30 * HOUR_MS, tv="20.0 °C")),
                "broken",
                json.dumps(_line(now - HOUR_MS, tv="30.0 °C")),
            ]
        )
        + "\n",
        encoding="utf-8",
    )
    entry = await _setup(hass, can=can_esp, options=DEBUG)
    store = _store(entry)
    tv = store.values.series["can.tv"]
    assert tv.value(0) == 30.0
    text = file.read_text(encoding="utf-8")
    assert "broken" not in text
    assert "20.0" not in text


async def test_store_off_and_recording(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    hass_ws_client: WebSocketGenerator,
    file: Path,
    tmp_path: Path,
) -> None:
    """A recording empties the store; without the debug panel there is none."""
    from custom_components.daikin_heat_pump_control import recording  # noqa: PLC0415

    entry = await _setup(hass, can=can_esp, options=DEBUG)
    store = _store(entry)
    await run_bus(hass, freezer, 10)
    assert store.keys()["values"]
    recordings = entry.runtime_data.recordings
    with patch.object(recording, "recordings_dir", return_value=tmp_path / "rec"):
        recordings.folder = tmp_path / "rec"
        await recordings.async_start(1)
        assert store.keys()["values"] == []
        await recordings.async_stop()
    await store.async_flush()
    assert file.exists()

    hass.config_entries.async_update_entry(entry, options={})
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.runtime_data.debug_store is None
    assert not file.exists()
    client = await hass_ws_client(hass)
    result = await _ws(client, {"type": f"{PREFIX}/series/get", "ids": []})
    assert result["error"]["code"] == "no_store"


async def test_store_removed_with_the_entry(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    file: Path,
) -> None:
    """Removing the config entry removes the file."""
    entry = await _setup(hass, can=can_esp, options=DEBUG)
    await run_bus(hass, freezer, 5)
    await _store(entry).async_flush()
    assert file.exists()
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert not file.exists()


async def test_store_loads_a_recording(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    hass_ws_client: WebSocketGenerator,
    file: Path,
    tmp_path: Path,
) -> None:
    """A finished recording replaces the store; live lines stay out until live."""
    from custom_components.daikin_heat_pump_control import recording  # noqa: PLC0415

    entry = await _setup(hass, can=can_esp, options=DEBUG)
    store = _store(entry)
    recordings = entry.runtime_data.recordings
    with patch.object(recording, "recordings_dir", return_value=tmp_path / "rec"):
        recordings.folder = tmp_path / "rec"
        await recordings.async_start(1)
        await run_bus(hass, freezer, 30)
        await recordings.async_stop()
    [item] = recordings.items
    await run_bus(hass, freezer, 30)
    client = await hass_ws_client(hass)
    missing = await _ws(
        client, {"type": f"{PREFIX}/store/load", "recording_id": "nope"}
    )
    assert missing["error"]["code"] == "not_found"
    loaded = await _ws(
        client, {"type": f"{PREFIX}/store/load", "recording_id": item["id"]}
    )
    assert loaded["success"]
    keys = store.keys()
    assert keys["source"] == "recording"
    assert keys["name"] == item["id"]
    assert keys["lines"] == item["lines"]
    assert "can.tv" in {value["id"] for value in keys["values"]}

    # no live lines while the recording is shown, also after a reload
    await run_bus(hass, freezer, 30)
    assert store.keys()["lines"] == item["lines"]
    await store.async_trim(store.keys()["last"] + 1)
    assert store.keys()["lines"] == item["lines"]
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    store = _store(entry)
    assert store.keys()["source"] == "recording"
    assert store.keys()["lines"] == item["lines"]

    # a span ending with the newest line
    last = store.keys()["last"]
    span = store.series(["can.tv"], span=5000)
    assert span["end"] == last
    assert span["start"] == last - 5000
    assert span["first"] == store.keys()["first"]
    assert span["last"] == last

    # back to live: empty, live lines come in again
    await store.async_clear()
    assert store.keys()["source"] == "live"
    assert store.keys()["name"] is None
    await run_bus(hass, freezer, 10)
    assert store.keys()["lines"] > 0


async def test_store_imports_a_log(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    hass_client: ClientSessionGenerator,
    hass_admin_user: Any,
    tmp_path: Path,
) -> None:
    """An uploaded log replaces the store like a recording."""
    entry = await _setup(hass, can=can_esp, options=DEBUG)
    store = _store(entry)
    await run_bus(hass, freezer, 10)
    head = '{"format":"daikin_heat_pump_control.debug_log","version":1,"lines":['
    lines = [_line(1000 + i, tv=f"{30 + i}.0 °C") for i in range(3)]
    text = head + "\n" + ",\n".join(json.dumps(line) for line in lines) + "\n]}\n"
    client = await hass_client()
    url = "/api/daikin_heat_pump_control/debug/import?name=maik.json.gz"

    response = await client.post(url, data=b"plain")
    assert response.status == 400
    assert await response.text() == "not_gzip"
    empty = gzip.compress(b'{"lines":[]}')
    response = await client.post(url, data=empty)
    assert await response.text() == "no_lines"
    assert store.keys()["source"] == "live"
    response = await client.post(url, data=b"\x1f\x8bbroken")
    assert await response.text() == "unreadable"

    response = await client.post(url, data=gzip.compress(text.encode()))
    assert response.status == 200
    keys = await response.json()
    assert keys["source"] == "import"
    assert keys["name"] == "maik.json.gz"
    assert keys["lines"] == 3
    tv = store.values.series["can.tv"]
    assert [tv.value(i) for i in range(len(tv))] == [30.0, 31.0, 32.0]
    await run_bus(hass, freezer, 10)
    assert store.keys()["lines"] == 3

    with patch.object(debug_store, "MAX_IMPORT_BYTES", 10):
        response = await client.post(url, data=gzip.compress(text.encode()))
    assert response.status == 413

    hass_admin_user.groups = []
    response = await client.post(url, data=gzip.compress(text.encode()))
    assert response.status == 401


async def test_store_recording_on_and_off(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    uart_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    hass_ws_client: WebSocketGenerator,
    tmp_path: Path,
) -> None:
    """The live lines can be stopped; a long recording keeps them on."""
    from custom_components.daikin_heat_pump_control import recording  # noqa: PLC0415

    entry = await _setup(
        hass,
        can=can_esp,
        uart=uart_esp,
        options={**DEBUG, "outdoor_unit": "RRLQ008CAV3", "uart_protocol": "i"},
    )
    store = _store(entry)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": f"{PREFIX}/store/subscribe"})
    assert (await client.receive_json())["success"]
    state = (await client.receive_json())["event"]
    assert state["recording"] is True
    assert state["recording_locked"] is False
    assert state["device"]["outdoor_unit"] == "RRLQ008CAV3"

    # new lines go to the subscribers, filtered by bus and text
    await client.send_json_auto_id(
        {"type": f"{PREFIX}/lines/subscribe", "buses": ["uart"], "text": "40 30"}
    )
    lines_sub = (await client.receive_json())["id"]
    await run_bus(hass, freezer, 10)
    sent: list[dict[str, Any]] = []
    while True:
        message = await client.receive_json()
        if message["id"] == lines_sub:
            sent += message["event"]["lines"]
            if sent:
                break
    assert sent
    assert all(line["bus"] == "uart" for line in sent)
    assert all("40 30" in json.dumps(line) for line in sent)
    assert set(store.keys()["buses"]) == {"can", "uart"}
    page = await store.async_lines(buses=["can"], limit=50)
    assert page["lines"]
    assert {line["bus"] for line in page["lines"]} == {"can"}
    # the water side logs its values once, with the bus of its unique ids
    can_calc = await store.async_lines(buses=["can"], text='"calc"', limit=1000)
    assert any(
        value["key"] == "temperature_spread_raw"
        for line in can_calc["lines"]
        for value in line["values"]
    )
    uart_calc = await store.async_lines(buses=["uart"], text='"calc"', limit=1000)
    assert not any(
        value["key"] == "temperature_spread_raw"
        for line in uart_calc["lines"]
        for value in line["values"]
    )

    # a subscription without the lines of computed values
    await client.send_json_auto_id(
        {"type": f"{PREFIX}/lines/subscribe", "buses": ["can"], "calc": False}
    )
    plain_sub = (await client.receive_json())["id"]
    await run_bus(hass, freezer, 10)
    plain: list[dict[str, Any]] = []
    while not plain:
        message = await client.receive_json()
        if message["id"] == plain_sub:
            plain += message["event"]["lines"]
    assert all(line["dir"] != "calc" for line in plain)

    stop = await _ws(client, {"type": f"{PREFIX}/store/record", "on": False})
    assert stop["success"]
    lines = store.keys()["lines"]
    await run_bus(hass, freezer, 10)
    assert store.keys()["lines"] == lines
    # nothing falls out while stopped
    await store._on_trim(None)
    assert store.keys()["lines"] == lines
    # the state outlasts a reload
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    store = _store(entry)
    assert store.recording is False
    await run_bus(hass, freezer, 5)
    assert store.keys()["lines"] == lines
    # clearing keeps it stopped
    await store.async_clear()
    assert store.recording is False

    # a long recording switches it on and keeps it on
    recordings = entry.runtime_data.recordings
    with patch.object(recording, "recordings_dir", return_value=tmp_path / "rec"):
        recordings.folder = tmp_path / "rec"
        await recordings.async_start(1)
        assert store.recording is True
        assert store.keys()["recording_locked"] is True
        client = await hass_ws_client(hass)
        locked = await _ws(client, {"type": f"{PREFIX}/store/record", "on": False})
        assert locked["error"]["code"] == "locked"
        await recordings.async_stop()
    assert store.keys()["recording_locked"] is False
    await store.async_record(True)


async def test_store_save_export_and_failed_load(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    hass_ws_client: WebSocketGenerator,
    hass_client: ClientSessionGenerator,
    tmp_path: Path,
) -> None:
    """The live store becomes a recording or a download; a bad file changes nothing."""
    from custom_components.daikin_heat_pump_control import recording  # noqa: PLC0415

    entry = await _setup(hass, can=can_esp, options=DEBUG)
    store = _store(entry)
    recordings = entry.runtime_data.recordings
    client = await hass_ws_client(hass)
    with patch.object(recording, "recordings_dir", return_value=tmp_path / "rec"):
        recordings.folder = tmp_path / "rec"
        empty = await _ws(client, {"type": f"{PREFIX}/store/save"})
        assert empty["error"]["code"] == "empty"
        await run_bus(hass, freezer, 20)
        with patch.object(recording, "_disk_usage", return_value=(50 << 20, 1 << 35)):
            full = await _ws(client, {"type": f"{PREFIX}/store/save"})
        assert full["error"]["code"] == "disk_full"
        assert not recordings.items
        saved = await _ws(client, {"type": f"{PREFIX}/store/save"})
        assert saved["success"]
        [item] = recordings.items
        assert item["id"] == saved["result"]["recording_id"]
        assert item["reason"] == "saved"
        assert item["lines"] == store.keys()["lines"]
        assert item["master"] is None
        assert item["contents"] is None
        with gzip.open(recordings.file(item["id"]), "rt", encoding="utf-8") as file:
            data = json.load(file)
        assert len(data["lines"]) == item["lines"]
        assert data["recording"]["saved"] is True
        assert data["device"]["integration"]
        busy = await _ws(client, {"type": f"{PREFIX}/store/save"})
        assert busy["error"]["code"] == "busy"

        # loaded: the head comes from the file, saving is not possible
        loaded = await _ws(
            client, {"type": f"{PREFIX}/store/load", "recording_id": item["id"]}
        )
        assert loaded["success"]
        assert store.device == data["device"]
        not_live = await _ws(client, {"type": f"{PREFIX}/store/save"})
        assert not_live["error"]["code"] == "not_live"
        stop = await _ws(client, {"type": f"{PREFIX}/store/record", "on": True})
        assert stop["error"]["code"] == "not_live"

        # a broken file leaves the store as it is
        broken = tmp_path / "broken.json.gz"
        broken.write_bytes(b"\x1f\x8bnot really")
        lines = store.keys()["lines"]
        with pytest.raises(debug_store.LoadError):
            await store.async_load(broken, "import", "broken")
        assert store.keys()["source"] == "recording"
        assert store.keys()["lines"] == lines
        assert not store.path.with_suffix(".load").exists()

        await store.async_clear()
        assert store.recording is True
        await run_bus(hass, freezer, 5)
        await recordings.async_start(1)
        running = await _ws(client, {"type": f"{PREFIX}/store/save"})
        assert running["error"]["code"] == "busy"
        await recordings.async_stop()

    # export: the whole store as a log file
    http = await hass_client()
    response = await http.get("/api/daikin_heat_pump_control/debug/export")
    assert response.status == 200
    assert "daikin-debug-" in response.headers["Content-Disposition"]
    exported = json.loads(gzip.decompress(await response.read()))
    assert exported["format"] == "daikin_heat_pump_control.debug_log"
    assert len(exported["lines"]) == store.keys()["lines"]
    assert exported["device"]["integration"]


def test_supported_values() -> None:
    """The values offered for the device of a head, without omitted ones."""
    head = {
        "bridges": [{"buses": ["can"]}, {"buses": ["uart"]}],
        "indoor_unit": "RHSX08P50D",
        "outdoor_unit": "RRGA08DAV3",
        "uart_protocol": "auto",
        "uart_detected_protocol": "i",
    }
    values = {value["id"]: value for value in supported_values(head)}
    assert values["can.tv"]["group"] == "dashboard"
    assert values["uart.outdoor_fans"]["group"] == "equipment"
    assert values["uart.water_pump"]["name"].endswith(".binary_sensor.water_pump.name")
    # the water side is logged with the bus of its unique ids
    assert values["can.temperature_spread"]["disabled"] is False
    # values the indoor unit does not report
    for omitted in (
        "can.circulation_pump",
        "uart.circulation_pump",
        "can.status_kesselpumpe",
    ):
        assert omitted not in values
    # internal values have no entity
    assert "can.software_c0b4" not in values
    # COP and EER only with an electric power
    assert "can.cop" not in values
    with_power = {
        value["id"] for value in supported_values({**head, "electric_power": True})
    }
    assert {"can.cop", "can.cop_raw", "can.eer", "can.eer_raw"} <= with_power
    only_uart = supported_values({**head, "bridges": [{"buses": ["uart"]}]})
    assert {value["bus"] for value in only_uart} == {"uart"}
    assert supported_values(None) == []
