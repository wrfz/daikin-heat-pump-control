"""Counting the defrosts: log, periods, entities and the panel data."""

import asyncio
from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from freezegun.api import FrozenDateTimeFactory
import pytest
from pytest_homeassistant.components.recorder.common import async_wait_recording_done
from pytest_homeassistant.typing import WebSocketGenerator

from custom_components.daikin_heat_pump_control.logic.defrost_stats import (
    DAYS_30,
    MONTH,
    SEASON,
    TODAY,
    TOTAL,
    Conditions,
    DefrostLog,
    Totals,
    defrost_intervals,
    season_start,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util

from helpers import ENTRY_ID, daikin_entry, run_bus, setup_can, state_of
from sim.esp import SimulatedEsp
from sim.heat_pump import HeatPump

BERLIN = ZoneInfo("Europe/Berlin")
STATE = (0xFA, 0xC0, 0xF6)
MODE = (0xFA, 0x01, 0x12)
STORAGE_KEY = f"daikin_heat_pump_control.{ENTRY_ID}.defrosts"


async def _receive(client: Any) -> dict[str, Any]:
    """Return the next message; fail at once instead of waiting for the bus."""
    return await asyncio.wait_for(client.receive_json(), 1)


def _at(day: date, hour: int, minute: int = 0) -> datetime:
    return datetime(day.year, day.month, day.day, hour, minute, tzinfo=BERLIN)


def _defrost(
    log: DefrostLog, day: date, hour: int, minutes: int, **conditions: Any
) -> None:
    log.update(True, _at(day, hour), Conditions(outdoor=1.0))
    log.update(False, _at(day, hour, minutes), Conditions(**conditions))


def test_season_start() -> None:
    """The heating season starts on July 1."""
    assert season_start(date(2026, 12, 10)) == date(2026, 7, 1)
    assert season_start(date(2027, 3, 1)) == date(2026, 7, 1)
    assert season_start(date(2027, 7, 1)) == date(2027, 7, 1)


def test_periods() -> None:
    """Count and duration per period, counted on the day of the start."""
    log = DefrostLog()
    today = date(2026, 12, 10)
    _defrost(log, today, 8, 5)
    _defrost(log, today, 12, 4, return_temperature=40.5, optimized=True)
    _defrost(log, today - timedelta(days=12), 3, 6)  # last month
    _defrost(log, today - timedelta(days=40), 3, 6)  # this season
    _defrost(log, date(2026, 5, 1), 3, 6)  # last season
    assert log.totals(TODAY, today).count == 2
    assert log.totals(TODAY, today).seconds == 9 * 60
    assert log.totals(MONTH, today).count == 2
    assert log.totals(DAYS_30, today).count == 3
    assert log.totals(SEASON, today).count == 4
    assert log.totals(TOTAL, today).count == 5
    assert log.last == {
        "start": _at(date(2026, 5, 1), 3).isoformat(),
        "seconds": 360.0,
        "outdoor": 1.0,
        "return_temperature": None,
        "optimized": None,
    }
    days = log.daily(today, 30)
    assert len(days) == 30
    assert days[-1] == {"date": "2026-12-10", "count": 2, "seconds": 540.0}
    assert days[-13]["count"] == 1


def test_restart() -> None:
    """The log is stored; a defrost running at the restart goes on."""
    log = DefrostLog()
    day = date(2026, 12, 10)
    assert log.update(True, _at(day, 8), Conditions())
    assert not log.update(True, _at(day, 8, 1), Conditions())
    restored = DefrostLog(log.data())
    assert not restored.update(True, _at(day, 8, 2), Conditions())
    assert restored.update(False, _at(day, 8, 5), Conditions())
    assert restored.totals(TODAY, day).count == 1
    assert restored.totals(TODAY, day).seconds == 300
    # a defrost whose end was missed keeps its count but no duration
    restored.update(True, _at(day, 10), Conditions())
    restored.update(False, _at(day, 12), Conditions())
    assert restored.totals(TODAY, day).count == 2
    assert restored.totals(TODAY, day).seconds == 300
    assert restored.last is not None
    assert restored.last["seconds"] is None
    # unknown state: nothing changes
    assert not restored.update(None, _at(day, 13), Conditions())
    # old days are dropped
    restored.update(True, _at(day + timedelta(days=500), 1), Conditions())
    assert "2026-12-10" not in restored.days
    assert DefrostLog({"days": {"2026-12-10": "broken"}}).days == {}


async def _defrost_on_bus(
    hass: HomeAssistant, heat_pump: HeatPump, freezer: FrozenDateTimeFactory
) -> None:
    """Let the simulated heat pump defrost for 4 min with the optimization's summer."""
    heat_pump.set_can(0x180, STATE, b"\x00\x03")  # defrosting
    heat_pump.set_can(0x180, MODE, b"\x05\x00")  # summer (optimized)
    await run_bus(hass, freezer, 240, step=1)
    heat_pump.set_can(0x180, STATE, b"\x00\x01")  # heating
    await run_bus(hass, freezer, 60, step=1)


async def test_defrost_entities(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    heat_pump: HeatPump,
    freezer: FrozenDateTimeFactory,
    hass_storage: dict[str, Any],
) -> None:
    """A defrost of the heat pump is counted, its duration and conditions kept."""
    await hass.config.async_set_time_zone("Europe/Berlin")
    freezer.move_to("2026-12-10 23:40:00+01:00")
    await setup_can(hass, can_esp, options={"interval_state": 2})
    await run_bus(hass, freezer, 40)
    assert state_of(hass, "sensor.daikin_heat_pump_defrosts_today") == "0"
    assert state_of(hass, "sensor.daikin_heat_pump_last_defrost") == "unknown"

    await _defrost_on_bus(hass, heat_pump, freezer)
    for name in ("defrosts", "defrosts_today", "defrosts_heating_season"):
        assert state_of(hass, f"sensor.daikin_heat_pump_{name}") == "1"
    minutes = float(state_of(hass, "sensor.daikin_heat_pump_defrost_time_today"))
    assert 3.5 <= minutes <= 4.5
    last = hass.states.get("sensor.daikin_heat_pump_last_defrost")
    assert last is not None
    assert last.attributes["outdoor_temperature"] == -5.0
    assert last.attributes["return_temperature"] == 25.0
    assert last.attributes["optimized"] is True

    # stored, and the next day starts at zero
    await run_bus(hass, freezer, 15, step=1)
    assert hass_storage[STORAGE_KEY]["data"]["total_count"] == 1
    await run_bus(hass, freezer, 900, step=5)  # past midnight
    assert state_of(hass, "sensor.daikin_heat_pump_defrosts_today") == "0"
    assert state_of(hass, "sensor.daikin_heat_pump_defrosts_this_month") == "1"
    assert state_of(hass, "sensor.daikin_heat_pump_defrosts") == "1"


async def test_defrost_panel_data(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    hass_ws_client: WebSocketGenerator,
    hass_storage: dict[str, Any],
) -> None:
    """The panel gets the periods, the days and the last defrosts of the stored log."""
    log = DefrostLog()
    today = dt_util.now().date()
    _defrost(log, today, 0, 5, return_temperature=40.5, optimized=True)
    hass_storage[STORAGE_KEY] = {
        "version": 1,
        "minor_version": 1,
        "key": STORAGE_KEY,
        "data": log.data(),
    }
    await setup_can(hass, can_esp)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id(
        {"type": "daikin_heat_pump_control/defrosts/subscribe"}
    )
    assert (await _receive(client))["success"]
    event = (await _receive(client))["event"]
    assert event["periods"]["season"] == {"count": 1, "seconds": 300}
    assert event["periods"]["total"]["count"] == 1
    assert event["season_start"] == season_start(today).isoformat()
    assert len(event["days"]) == 30
    assert event["events"][0]["return_temperature"] == 40.5
    assert event["running"] is None


async def test_no_defrost_data(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, uart_esp: SimulatedEsp
) -> None:
    """Without a defrost value (no CAN, no defrost flag) the panel gets an error."""
    entry = daikin_entry(
        hass,
        uart=uart_esp,
        options={"outdoor_unit": "RRLQ008BAV3", "uart_protocol": "s"},
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    client = await hass_ws_client(hass)
    await client.send_json_auto_id(
        {"type": "daikin_heat_pump_control/defrosts/subscribe"}
    )
    result = await _receive(client)
    assert not result["success"]


@pytest.mark.parametrize("uart_keys", [["defrost_operation"], ["tv"]])
def test_offered_without_can(uart_keys: list[str]) -> None:
    """Without CAN the defrost values need the flag of the outdoor unit."""
    from custom_components.daikin_heat_pump_control import water  # noqa: PLC0415

    offered = water.offered("defrost_count", False, uart_keys)
    assert offered is ("defrost_operation" in uart_keys)
    assert water.offered("defrost_count", True, [])


def test_defrost_intervals() -> None:
    """Defrosts from recorded states; unknown and unavailable change nothing."""
    base = datetime(2026, 12, 1, 8, 0, tzinfo=BERLIN)
    minute = timedelta(minutes=1)
    states = [
        (base, "heating"),
        (base + minute, "defrosting"),
        (base + 2 * minute, "unavailable"),
        (base + 3 * minute, "defrosting"),
        (base + 5 * minute, "heating"),
        (base + 9 * minute, "Abtauen"),
    ]
    assert defrost_intervals(states, {"defrosting", "Abtauen"}) == [
        (base + minute, base + 5 * minute),
        (base + 9 * minute, None),
    ]


def test_add_past() -> None:
    """Recorded defrosts before the log counted itself are added once."""
    log = DefrostLog()
    day = date(2026, 12, 10)
    log.update(False, _at(day, 9), Conditions())
    assert log.since == _at(day, 9).isoformat()
    _defrost(log, day, 10, 5)
    added = log.add_past(
        [
            (_at(day, 3), _at(day, 3, 4)),
            (_at(day - timedelta(days=2), 3), None),
            (_at(day, 9, 30), _at(day, 9, 35)),  # after since: counted live
        ],
        day,
    )
    assert added == 2
    assert log.imported
    assert log.totals(TODAY, day) == Totals(2, 540.0)
    assert log.totals(TOTAL, day).count == 3
    assert [event["start"] for event in log.events] == [
        _at(day - timedelta(days=2), 3).isoformat(),
        _at(day, 3).isoformat(),
        _at(day, 10).isoformat(),
    ]
    assert DefrostLog(log.data()).imported


@pytest.fixture
def mock_recorder_before_hass(async_test_recorder: Any) -> None:
    """Set up the test recorder before Home Assistant starts."""


@pytest.mark.usefixtures("recorder_mock")
async def test_import_recorded_defrosts(
    hass: HomeAssistant,
    can_esp: SimulatedEsp,
    freezer: FrozenDateTimeFactory,
    hass_storage: dict[str, Any],
) -> None:
    """The defrosts in the recorded states of this and the previous component are taken once."""
    now = dt_util.utcnow()
    legacy = "sensor.hpsu_can_betriebsart"
    hass_storage[f"daikin_heat_pump_control.{ENTRY_ID}.migration"] = {
        "version": 1,
        "minor_version": 1,
        "key": f"daikin_heat_pump_control.{ENTRY_ID}.migration",
        "data": {"captured": {"can": {legacy: "mode_of_operating"}}, "done": True},
    }
    entry = daikin_entry(hass, can=can_esp)
    own = (
        er.async_get(hass)
        .async_get_or_create(
            "sensor",
            "daikin_heat_pump_control",
            f"{ENTRY_ID}_can_mode_of_operating",
            config_entry=entry,
            suggested_object_id="daikin_can_operating_state",
        )
        .entity_id
    )
    minute = timedelta(minutes=1)
    for entity_id, start, states in (
        (
            legacy,
            now - timedelta(days=3),
            ["Heizen", "Abtauen", "", "", "", "", "Heizen"],
        ),
        (own, now - timedelta(days=1), ["heating", "defrosting", "", "", "heating"]),
        # the previous component ran on: only the time before this one counts
        (legacy, now - timedelta(days=1) + 10 * minute, ["Abtauen", "", "Heizen"]),
    ):
        for offset, state in enumerate(states):
            if state:
                freezer.move_to(start + offset * minute)
                hass.states.async_set(entity_id, state)
                await hass.async_block_till_done()
    await async_wait_recording_done(hass)
    freezer.move_to(now)
    hass.states.async_remove(own)

    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    log = entry.runtime_data.water.defrosts
    assert log is not None
    assert log.imported
    assert log.total == Totals(2, 5 * 60 + 3 * 60)
    await run_bus(hass, freezer, 11, step=1)
    stored = hass_storage[f"daikin_heat_pump_control.{ENTRY_ID}.defrosts"]
    assert stored["data"]["imported"] is True
    assert state_of(hass, "sensor.daikin_heat_pump_defrosts") == "2"

    # once only
    await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert entry.runtime_data.water.defrosts.total.count == 2
