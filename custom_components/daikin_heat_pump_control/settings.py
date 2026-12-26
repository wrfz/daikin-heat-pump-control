"""The settings of the RoCon: their groups and the log of their changes.

The settings are the CAN values the integration writes, without the one-time
hot water run. The change log keeps every change of a setting with its source
in `<config>/daikin_heat_pump_control/changes.json`, independent of the config
entry.
"""

from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
import logging
import math
from pathlib import Path
from typing import Any, Final

from homeassistant.core import CALLBACK_TYPE, Context, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.json import save_json
from homeassistant.util import dt as dt_util
from homeassistant.util.json import load_json

from .can.table import CanValue
from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)

# The settings by group, in the order of the panel.
SETTING_GROUPS: Final[dict[str, tuple[str, ...]]] = {
    "operation": (
        "operating_mode",
        "quiet",
        "target_room1_temperature",
        "target_room2_temperature",
        "target_room3_temperature",
        "sg_mode",
        "smart_grid",
        "room_therm",
    ),
    "heating": (
        "hk_function",
        "heating_curve",
        "flow_temperature_day",
        "flow_temperature_night",
        "min_target_flow_temp",
        "max_target_flow_temp",
        "max_heating_temperature",
        "heating_limit_day",
        "heating_limit_night",
        "building_insulation",
        "supply_temperature_adjustment_heating",
        "t_h_c_switch",
        "temperature_antifreeze",
    ),
    "hot_water": (
        "target_hot_water_temperature_1",
        "target_hot_water_temperature_2",
        "target_hot_water_temperature_3",
        "hp_hyst_tdhw",
        "t_dhw_1_min",
        "max_dhw_loading",
        "dhw_off_time",
        "tdiff_dhw_ch",
        "delta_temp_dhw",
        "antileg_temp",
        "antileg_day",
        "circulation_with_dhw_program",
        "circulation_interval_on",
        "circulation_interval_off",
    ),
    "cooling": (
        "start_t_out_cooling",
        "max_t_out_cooling",
        "t_flow_cooling_start",
        "t_flow_cooling_max",
        "min_t_flow_cooling",
        "t_flow_cooling",
        "cooling_setpoint_adj",
        "supply_temperature_adjustment_cooling",
    ),
    "hydraulics": (
        "circulation_pump_min",
        "circulation_pump_max",
        "delta_temp_ch",
        "flow_rate_setpoint",
        "flow_rate_min",
        "flow_rate_hyst",
        "set_pressure",
        "max_pressure_drop",
        "max_pressure",
        "min_pressure",
    ),
    "heat_sources": (
        "function_ehs",
        "power_dhw",
        "power_ehs_1",
        "power_ehs_2",
        "power_biv",
        "delay_time_for_backup_heating",
        "ch_support",
        "ht_nt_func",
        "ht_nt_contact",
    ),
    "devices": ("indoor_unit", "outdoor_unit"),
}
GROUP_OF: Final[dict[str, str]] = {
    key: group for group, keys in SETTING_GROUPS.items() for key in keys
}
# Written settings that are no settings: the one-time hot water run.
NOT_SETTINGS: Final = frozenset({"1_dhw"})
# Settings not chosen by default when a backup is restored: they change in
# operation or a higher-level control sets them.
NOT_PRESELECTED: Final = frozenset(
    {"operating_mode", "sg_mode", "smart_grid", "room_therm", "max_target_flow_temp"}
)
# Within this time a heard write of the control panel names it as the source.
PANEL_WINDOW_MS: Final = 10_000
# A raw write names the source of the next change of its register within this
# time (the register is read again only after its interval).
RAW_WINDOW_MS: Final = 300_000

CHANGES_FORMAT: Final = "daikin_heat_pump_control.changes"
CHANGES_VERSION: Final = 1
SAVE_DELAY: Final = 10.0
MAX_CHANGES_PAGE: Final = 500


def setting_keys(values: Mapping[str, CanValue], omitted: Iterable[str]) -> list[str]:
    """Return the keys of the settings of a heat pump, in the order of the groups."""
    skipped = set(omitted)
    return [
        key
        for keys in SETTING_GROUPS.values()
        for key in keys
        if key in values and values[key].can_write and key not in skipped
    ]


def same_state(first: object, second: object) -> bool:
    """Return True if two states of a setting are equal."""
    if isinstance(first, bool) or isinstance(second, bool):
        return first is second
    if isinstance(first, int | float) and isinstance(second, int | float):
        return math.isclose(first, second, abs_tol=1e-6)
    return first == second


@dataclass(frozen=True, slots=True, kw_only=True)
class ChangeSource:
    """Who changed a setting."""

    # panel, home_assistant, integration, backup, offline or unknown
    source: str
    user_id: str | None = None
    # automation or script whose run changed it
    by: str | None = None
    context: str | None = None
    # integration: defrost, hot_water, raw
    reason: str | None = None
    backup: str | None = None

    def as_dict(self) -> dict[str, Any]:
        """Return the source for an entry, without empty fields."""
        return {
            key: value
            for key, value in (
                ("source", self.source),
                ("user_id", self.user_id),
                ("by", self.by),
                ("context", self.context),
                ("reason", self.reason),
                ("backup", self.backup),
            )
            if value is not None
        }


UNKNOWN: Final = ChangeSource(source="unknown")
PANEL: Final = ChangeSource(source="panel")


def context_source(hass: HomeAssistant, context: Context | None) -> ChangeSource:
    """Return the source of a write from Home Assistant with the user or run."""
    if context is None:
        return ChangeSource(source="home_assistant")
    by = next(
        (
            state.entity_id
            for state in hass.states.async_all(("automation", "script"))
            if state.context.id == context.id
        ),
        None,
    )
    return ChangeSource(
        source="home_assistant",
        user_id=context.user_id,
        by=by,
        context=context.id,
    )


def changes_path(hass: HomeAssistant) -> Path:
    """Return the file of the change log."""
    return Path(hass.config.path(DOMAIN, "changes.json"))


def _load(path: Path) -> dict[str, Any] | None:
    if not path.exists():
        return None
    data = load_json(path)
    return data if isinstance(data, dict) else None


def _save(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    save_json(str(path), data, atomic_writes=True)


type ChangeListener = Callable[[dict[str, Any]], None]


class ChangeLog:
    """Every change of a setting with its source, kept in a file."""

    def __init__(self, hass: HomeAssistant) -> None:
        """Initialize an empty log; `async_load` reads the file."""
        self.hass = hass
        self.path = changes_path(hass)
        self.entries: list[dict[str, Any]] = []
        # last known state of every setting, also across restarts
        self.last: dict[str, Any] = {}
        # settings with a value since the start of Home Assistant
        self._seen: set[str] = set()
        self._listeners: list[ChangeListener] = []
        self._save_later: CALLBACK_TYPE | None = None
        self._dirty = False
        # closed when the entry is unloaded: nothing is scheduled any more
        self._closed = False

    async def async_load(self) -> None:
        """Read the file; a missing or broken file gives an empty log."""
        try:
            data = await self.hass.async_add_executor_job(_load, self.path)
        except (OSError, ValueError, HomeAssistantError) as err:
            _LOGGER.warning("Change log %s not readable: %s", self.path, err)
            data = None
        if data is None:
            return
        entries = data.get("entries")
        last = data.get("last")
        self.entries = [item for item in entries or () if isinstance(item, dict)]
        self.last = dict(last) if isinstance(last, dict) else {}

    def observe(self, key: str, state: Any, source: ChangeSource) -> None:
        """Take the current state of a setting; log it if it changed."""
        first = key not in self._seen
        self._seen.add(key)
        if key not in self.last:
            self.last[key] = state
            self._schedule_save()
            return
        old = self.last[key]
        if same_state(old, state):
            return
        if first and source is UNKNOWN:
            source = ChangeSource(source="offline")
        entry = {
            "id": self.entries[-1]["id"] + 1 if self.entries else 1,
            "time": dt_util.utcnow().isoformat(),
            "key": key,
            "old": old,
            "new": state,
            **source.as_dict(),
        }
        self.entries.append(entry)
        self.last[key] = state
        self._schedule_save()
        for listener in list(self._listeners):
            listener(entry)

    def page(
        self,
        *,
        keys: Iterable[str] | None = None,
        sources: Iterable[str] | None = None,
        limit: int = 100,
        before: int | None = None,
    ) -> dict[str, Any]:
        """Return the newest entries that match, older than `before` (an id)."""
        wanted_keys = set(keys) if keys else None
        wanted_sources = set(sources) if sources else None
        found: list[dict[str, Any]] = []
        more = False
        for entry in reversed(self.entries):
            if before is not None and entry["id"] >= before:
                continue
            if not matches(entry, wanted_keys, wanted_sources):
                continue
            if len(found) == limit:
                more = True
                break
            found.append(entry)
        return {"entries": found, "more": more}

    @callback
    def async_subscribe(self, listener: ChangeListener) -> CALLBACK_TYPE:
        """Call `listener` with every new entry until removed."""
        self._listeners.append(listener)

        @callback
        def _remove() -> None:
            self._listeners.remove(listener)

        return _remove

    def _schedule_save(self) -> None:
        self._dirty = True
        if self._save_later is not None or self._closed:
            return

        @callback
        def _save_now(_now: Any) -> None:
            self._save_later = None
            self.hass.async_create_task(self.async_save(), f"{DOMAIN} change log")

        self._save_later = async_call_later(self.hass, SAVE_DELAY, _save_now)

    async def async_close(self) -> None:
        """Write the file and schedule no more saves; later changes stay in memory."""
        self._closed = True
        await self.async_save()

    async def async_save(self) -> None:
        """Write the file now if something changed."""
        if self._save_later is not None:
            self._save_later()
            self._save_later = None
        if not self._dirty:
            return
        self._dirty = False
        data = {
            "format": CHANGES_FORMAT,
            "version": CHANGES_VERSION,
            "entries": list(self.entries),
            "last": dict(self.last),
        }
        try:
            await self.hass.async_add_executor_job(_save, self.path, data)
        except OSError as err:
            _LOGGER.warning("Change log %s not written: %s", self.path, err)


def matches(
    entry: Mapping[str, Any], keys: set[str] | None, sources: set[str] | None
) -> bool:
    """Return True if an entry is one of the keys and sources (None: any)."""
    return (keys is None or entry["key"] in keys) and (
        sources is None or entry["source"] in sources
    )
