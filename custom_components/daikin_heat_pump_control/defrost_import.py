"""Take the defrosts before the statistics started from the recorded states.

Once per config entry, the recorded operating state gives the defrosts
before the log counted itself: the operating state of CAN (without CAN the
defrost flag of UART) and, for the time before it, the operating state of
the previous CAN component, as found for the statistics migration. Only
number and duration are known of these defrosts.
"""

from datetime import datetime
import logging
from typing import TYPE_CHECKING, Final

from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, State
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util

from .const import DOMAIN, Bus
from .entity import bus_unique_id
from .logic.defrost_stats import defrost_intervals

if TYPE_CHECKING:
    from .runtime import DaikinConfigEntry

_LOGGER = logging.getLogger(__name__)

OPERATING_STATE: Final = "mode_of_operating"
DEFROST_FLAG: Final = "defrost_operation"
# Defrost in the operating state: this integration, and the texts of the
# previous component in its languages.
DEFROSTING: Final = frozenset({"defrosting", "Abtauen", "Defrosting", "Sbrinamento"})
ON: Final = frozenset({"on"})


def _own_source(
    hass: HomeAssistant, entry: DaikinConfigEntry
) -> tuple[str, frozenset[str]] | None:
    """Return the entity and the defrost states of this integration's source."""
    registry = er.async_get(hass)
    for platform, bus, key, values in (
        (Platform.SENSOR, Bus.CAN, OPERATING_STATE, DEFROSTING),
        (Platform.BINARY_SENSOR, Bus.UART, DEFROST_FLAG, ON),
    ):
        entity_id = registry.async_get_entity_id(
            platform, DOMAIN, bus_unique_id(entry, bus, key)
        )
        if entity_id is not None:
            return entity_id, values
    return None


def _legacy_source(entry: DaikinConfigEntry) -> str | None:
    """Return the operating state entity of the previous CAN component."""
    migration = entry.runtime_data.migration
    if migration is None:
        return None
    for entity_id, key in migration.storage.captured.get(Bus.CAN, {}).items():
        if key == OPERATING_STATE:
            return entity_id
    return None


def _states(hass: HomeAssistant, entity_id: str, start: datetime) -> list[State]:
    """Return the recorded state changes of an entity (runs in the recorder executor)."""
    from homeassistant.components.recorder import history  # noqa: PLC0415

    return history.state_changes_during_period(
        hass,
        start,
        entity_id=entity_id,
        no_attributes=True,
        include_start_time_state=False,
    ).get(entity_id, [])


async def async_import_defrosts(hass: HomeAssistant, entry: DaikinConfigEntry) -> None:
    """Add the recorded defrosts before the log started, once."""
    water = entry.runtime_data.water
    log = water.defrosts if water is not None else None
    if water is None or log is None or log.imported:
        return
    if "recorder" not in hass.config.components:
        return
    from homeassistant.components.recorder import get_instance  # noqa: PLC0415

    now = dt_util.now()
    if log.since is None:
        log.since = now.isoformat()
    instance = get_instance(hass)
    oldest = datetime.fromtimestamp(0, dt_util.UTC)
    points: list[tuple[datetime, str]] = []
    own_first: datetime | None = None
    if (own := _own_source(hass, entry)) is not None:
        entity_id, values = own
        states = await instance.async_add_executor_job(_states, hass, entity_id, oldest)
        if states:
            own_first = states[0].last_changed
        points.extend(
            (state.last_changed, "defrosting" if state.state in values else state.state)
            for state in states
        )
    if (legacy := _legacy_source(entry)) is not None:
        states = await instance.async_add_executor_job(_states, hass, legacy, oldest)
        points.extend(
            (state.last_changed, state.state)
            for state in states
            if own_first is None or state.last_changed < own_first
        )
    intervals = [
        (
            dt_util.as_local(start),
            None if end is None else dt_util.as_local(end),
        )
        for start, end in defrost_intervals(points, DEFROSTING)
    ]
    added = log.add_past(intervals, now.date())
    _LOGGER.info("Took %d defrosts from the recorded states", added)
    water.defrosts_changed()
