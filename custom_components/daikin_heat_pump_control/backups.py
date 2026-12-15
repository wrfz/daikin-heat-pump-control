"""Backups of the settings of the RoCon: create, compare, restore, import.

Every backup is a file `<config>/daikin_heat_pump_control/backups/<id>.json`
in the format of the download, independent of the config entry. The list is
the content of the folder.
"""

import asyncio
from collections.abc import Callable
from datetime import datetime
import json
import logging
from pathlib import Path
import re
from typing import TYPE_CHECKING, Any, Final

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.loader import async_get_integration
from homeassistant.util import dt as dt_util
from homeassistant.util.file import write_utf8_file_atomic

from .can.table import CanValue, Platform
from .const import CONF_INDOOR_UNIT, CONF_OUTDOOR_UNIT, DOMAIN
from .coordinator import SettingsReadTimeout
from .settings import GROUP_OF, NOT_PRESELECTED, ChangeSource, same_state

if TYPE_CHECKING:
    from .coordinator import CanCoordinator
    from .runtime import DaikinConfigEntry

_LOGGER = logging.getLogger(__name__)

BACKUP_FORMAT: Final = "daikin_heat_pump_control.settings"
BACKUP_VERSION: Final = 1
# Largest file taken by an import.
MAX_IMPORT_BYTES: Final = 256 * 1024
MANUAL: Final = "manual"
AUTO: Final = "auto"
IMPORT: Final = "import"
# Settings of the RoCon that name the units: they must match to restore.
UNIT_SETTINGS: Final = ("indoor_unit", "outdoor_unit")
_ID: Final = re.compile(r"^\d{8}T\d{6}Z(-\d+)?$")

# Status of a setting in a comparison.
SAME: Final = "same"
DIFFERENT: Final = "different"
INVALID: Final = "invalid"
UNKNOWN_KEY: Final = "unknown"
ABSENT: Final = "absent"

# Results of restoring a setting.
_WRITE_RESULTS: Final = {
    "write_rejected": "rejected",
    "write_not_confirmed": "not_confirmed",
    "write_not_sent": "not_sent",
    "bus_unavailable": "not_sent",
    "not_master": "not_sent",
}


class BackupError(Exception):
    """An action on the backups failed; `code` names the reason."""

    def __init__(self, code: str, **details: Any) -> None:
        """Initialize with the reason and details for the panel."""
        super().__init__(code)
        self.code = code
        self.details = details


def backups_dir(hass: HomeAssistant) -> Path:
    """Return the folder of the backups."""
    return Path(hass.config.path(DOMAIN, "backups"))


def _read_all(folder: Path) -> dict[str, dict[str, Any]]:
    items: dict[str, dict[str, Any]] = {}
    if not folder.is_dir():
        return items
    for path in sorted(folder.glob("*.json")):
        if not _ID.match(path.stem):
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            check_backup(data)
        except (OSError, ValueError, BackupError) as err:
            _LOGGER.warning("Backup %s not readable: %s", path.name, err)
            continue
        items[path.stem] = data
    return items


def _write(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    write_utf8_file_atomic(
        str(path), json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    )


def _remove(path: Path) -> None:
    path.unlink(missing_ok=True)


def check_backup(data: Any) -> None:
    """Raise BackupError unless `data` is a backup this version can read."""
    if not isinstance(data, dict) or data.get("format") != BACKUP_FORMAT:
        raise BackupError("invalid_file")
    version = data.get("version")
    if not isinstance(version, int) or isinstance(version, bool):
        raise BackupError("invalid_file")
    if version > BACKUP_VERSION:
        raise BackupError("unsupported_version")
    values = data.get("values")
    if not isinstance(values, dict) or not all(
        isinstance(item, dict) and "state" in item for item in values.values()
    ):
        raise BackupError("invalid_file")
    if not isinstance(data.get("device", {}), dict):
        raise BackupError("invalid_file")


def restorable(value: CanValue, state: Any) -> Any:
    """Return the state the heat pump would store for a state of a backup.

    Raises TypeError or ValueError for a state the setting cannot take; a
    number outside the limits is not moved into them.
    """
    if (
        value.platform is Platform.NUMBER
        and isinstance(state, int | float)
        and not isinstance(state, bool)
        and value.minimum is not None
        and value.maximum is not None
        and not value.minimum <= state <= value.maximum
    ):
        raise ValueError(f"{state} is outside the limits of {value.key}")
    wanted = value.normalize(state)
    value.encode(wanted)
    return wanted


def summary(backup_id: str, data: dict[str, Any]) -> dict[str, Any]:
    """Return a backup without its values, for the list."""
    return {
        "id": backup_id,
        "name": data.get("name") or backup_id,
        "created": data.get("created"),
        "origin": data.get("origin"),
        "user": data.get("user"),
        "device": data.get("device", {}),
        "count": len(data["values"]),
    }


type BackupsListener = Callable[[], None]
type ResultListener = Callable[[dict[str, Any]], None]


class SettingsBackups:
    """The backups in the folder and the actions on them."""

    def __init__(self, hass: HomeAssistant, entry: DaikinConfigEntry) -> None:
        """Initialize; `async_load` reads the folder."""
        self.hass = hass
        self.entry = entry
        self.folder = backups_dir(hass)
        self._items: dict[str, dict[str, Any]] = {}
        self._listeners: list[BackupsListener] = []
        self._lock = asyncio.Lock()

    async def async_load(self) -> None:
        """Read the backups in the folder."""
        self._items = await self.hass.async_add_executor_job(_read_all, self.folder)

    # ----------------------------------------------------------------- list

    def summaries(self) -> list[dict[str, Any]]:
        """Return the backups without values, newest first."""
        return [
            summary(backup_id, self._items[backup_id])
            for backup_id in sorted(self._items, reverse=True)
        ]

    def status(self) -> dict[str, Any]:
        """Return the settings of this heat pump and whether they can be written."""
        coordinator = self.entry.runtime_data.can
        if coordinator is None:
            return {"can": False, "master": False, "settings": []}
        return {
            "can": True,
            "master": coordinator.available and coordinator.master,
            "settings": [
                {
                    "key": key,
                    "group": GROUP_OF[key],
                    "platform": coordinator.values[key].platform.value,
                    "unit": coordinator.values[key].unit,
                }
                for key in coordinator.setting_keys
            ],
        }

    def get(self, backup_id: str) -> dict[str, Any]:
        """Return a whole backup as in its file."""
        if backup_id not in self._items:
            raise BackupError("not_found")
        return self._items[backup_id]

    @callback
    def async_subscribe(self, listener: BackupsListener) -> CALLBACK_TYPE:
        """Call `listener` whenever the list changes, until removed."""
        self._listeners.append(listener)

        @callback
        def _remove_listener() -> None:
            self._listeners.remove(listener)

        return _remove_listener

    def _changed(self) -> None:
        for listener in list(self._listeners):
            listener()

    def _new_id(self, now: datetime) -> str:
        base = now.strftime("%Y%m%dT%H%M%SZ")
        backup_id, count = base, 1
        while backup_id in self._items:
            count += 1
            backup_id = f"{base}-{count}"
        return backup_id

    async def _async_store(self, data: dict[str, Any]) -> str:
        backup_id = self._new_id(dt_util.utcnow())
        await self.hass.async_add_executor_job(
            _write, self.folder / f"{backup_id}.json", data
        )
        self._items[backup_id] = data
        self._changed()
        return backup_id

    # --------------------------------------------------------------- create

    def _coordinator(self) -> CanCoordinator:
        coordinator = self.entry.runtime_data.can
        if coordinator is None:
            raise BackupError("no_can")
        return coordinator

    async def _async_read(self) -> dict[str, dict[str, Any]]:
        coordinator = self._coordinator()
        try:
            return await coordinator.async_read_settings()
        except SettingsReadTimeout as err:
            raise BackupError("read_timeout", missing=err.missing) from err
        except HomeAssistantError as err:
            raise BackupError(_master_code(err)) from err

    async def _async_device(self) -> dict[str, Any]:
        integration = await async_get_integration(self.hass, DOMAIN)
        coordinator = self._coordinator()
        software = coordinator.state("controller_software")
        return {
            "integration": str(integration.version),
            "indoor_unit": self.entry.options.get(CONF_INDOOR_UNIT),
            "outdoor_unit": self.entry.options.get(CONF_OUTDOOR_UNIT),
            "rocon_software": software if isinstance(software, str) else None,
        }

    async def async_create(
        self, name: str, user: str | None, origin: str = MANUAL
    ) -> dict[str, Any]:
        """Wait for every setting and keep them as a backup; return its summary."""
        async with self._lock:
            return await self._async_create(name, user, origin)

    async def _async_create(
        self, name: str, user: str | None, origin: str
    ) -> dict[str, Any]:
        values = await self._async_read()
        data = {
            "format": BACKUP_FORMAT,
            "version": BACKUP_VERSION,
            "created": dt_util.utcnow().isoformat(),
            "name": name,
            "origin": origin,
            "user": user,
            "device": await self._async_device(),
            "values": values,
        }
        backup_id = await self._async_store(data)
        return summary(backup_id, data)

    # --------------------------------------------------------- file actions

    async def async_import(
        self, name: str, content: str, user: str | None
    ) -> dict[str, Any]:
        """Keep the content of a backup file as a new backup."""
        if len(content.encode("utf-8")) > MAX_IMPORT_BYTES:
            raise BackupError("too_large")
        try:
            data = json.loads(content)
        except ValueError as err:
            raise BackupError("invalid_file") from err
        check_backup(data)
        data = {
            **data,
            "name": name,
            "origin": IMPORT,
            "imported": dt_util.utcnow().isoformat(),
            "imported_by": user,
        }
        backup_id = await self._async_store(data)
        return summary(backup_id, data)

    async def async_rename(self, backup_id: str, name: str) -> None:
        """Give a backup a new name."""
        data = {**self.get(backup_id), "name": name}
        await self.hass.async_add_executor_job(
            _write, self.folder / f"{backup_id}.json", data
        )
        self._items[backup_id] = data
        self._changed()

    async def async_delete(self, backup_id: str) -> None:
        """Delete a backup and its file."""
        self.get(backup_id)
        await self.hass.async_add_executor_job(
            _remove, self.folder / f"{backup_id}.json"
        )
        del self._items[backup_id]
        self._changed()

    # -------------------------------------------------------------- compare

    def device_differences(self, data: dict[str, Any]) -> list[dict[str, Any]]:
        """Return the unit settings and options in which a backup differs.

        A backup belongs to this heat pump when there is none. A unit setting
        the backup does not hold is not compared.
        """
        coordinator = self._coordinator()
        values = data["values"]
        device = data.get("device", {})
        differences: list[dict[str, Any]] = [
            {
                "what": key,
                "backup": values[key]["state"],
                "current": coordinator.state(key),
            }
            for key in UNIT_SETTINGS
            if key in coordinator.setting_keys
            and key in values
            and not same_state(values[key]["state"], coordinator.state(key))
        ]
        differences.extend(
            {
                "what": f"option_{option}",
                "backup": device.get(option),
                "current": self.entry.options.get(option),
            }
            for option in (CONF_INDOOR_UNIT, CONF_OUTDOOR_UNIT)
            if device.get(option) != self.entry.options.get(option)
        )
        return differences

    def _rows(self, data: dict[str, Any]) -> list[dict[str, Any]]:
        coordinator = self._coordinator()
        values = data["values"]
        rows: list[dict[str, Any]] = []
        for key in coordinator.setting_keys:
            value = coordinator.values[key]
            current = coordinator.state(key)
            row: dict[str, Any] = {
                "key": key,
                "group": GROUP_OF[key],
                "platform": value.platform.value,
                "unit": value.unit,
                "main": value.category is None,
                "current": current,
                "backup": None,
            }
            if key not in values:
                row["status"] = ABSENT
            else:
                state = values[key]["state"]
                row["backup"] = state
                try:
                    wanted = restorable(value, state)
                except TypeError, ValueError:
                    row["status"] = INVALID
                else:
                    row["backup"] = wanted
                    row["status"] = SAME if same_state(wanted, current) else DIFFERENT
            rows.append(row)
        rows.extend(
            {
                "key": key,
                "group": GROUP_OF.get(key, "other"),
                "platform": None,
                "unit": None,
                "main": False,
                "current": None,
                "backup": values[key]["state"],
                "status": UNKNOWN_KEY,
            }
            for key in values
            if key not in coordinator.setting_keys
        )
        return rows

    async def async_compare(self, backup_id: str) -> dict[str, Any]:
        """Wait for every setting and compare a backup with the heat pump."""
        data = self.get(backup_id)
        await self._async_read()
        differences = self.device_differences(data)
        same_device = not differences
        software = data.get("device", {}).get("rocon_software")
        current_software = self._coordinator().state("controller_software")
        rows = self._rows(data)
        for row in rows:
            row["selected"] = (
                same_device
                and row["status"] == DIFFERENT
                and row["key"] not in NOT_PRESELECTED
            )
        return {
            "backup": summary(backup_id, data),
            "same_device": same_device,
            "differences": differences,
            "software": {"backup": software, "current": current_software},
            "rows": rows,
        }

    # -------------------------------------------------------------- restore

    async def async_restore(
        self,
        backup_id: str,
        keys: list[str],
        user: str | None,
        user_id: str | None,
        on_result: ResultListener,
    ) -> dict[str, Any]:
        """Write the chosen settings of a backup of this heat pump.

        First the current settings are kept as a backup. Configuration goes
        before the main controls; a failed setting does not stop the others.
        Returns the summary of the backup made before.
        """
        async with self._lock:
            data = self.get(backup_id)
            await self._async_read()
            if self.device_differences(data):
                raise BackupError("other_device")
            rows = {row["key"]: row for row in self._rows(data)}
            chosen = [
                key
                for key in keys
                if key in rows and rows[key]["status"] in (DIFFERENT, SAME)
            ]
            if len(chosen) != len(keys):
                raise BackupError("not_restorable")
            name = data.get("name") or backup_id
            # named after the restored backup; the panel says "before restoring"
            before = await self._async_create(name, user, AUTO)
            order = sorted(chosen, key=lambda key: rows[key]["main"])
            source = ChangeSource(source="backup", backup=name, user_id=user_id)
            coordinator = self._coordinator()
            for key in order:
                on_result(
                    await _async_restore_one(
                        coordinator, key, rows[key]["backup"], source
                    )
                )
            return before


def _master_code(err: HomeAssistantError) -> str:
    return "not_master" if err.translation_key == "not_master" else "unavailable"


async def _async_restore_one(
    coordinator: CanCoordinator, key: str, state: Any, source: ChangeSource
) -> dict[str, Any]:
    try:
        await coordinator.async_write(key, state, source=source)
    except HomeAssistantError as err:
        result: dict[str, Any] = {
            "key": key,
            "result": _WRITE_RESULTS.get(err.translation_key or "", "not_sent"),
        }
        if result["result"] == "rejected":
            result["actual"] = coordinator.state(key)
        return result
    return {"key": key, "result": "ok"}
