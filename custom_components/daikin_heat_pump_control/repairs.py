"""Repair flows of the integration.

Taking over the previous statistics, setting the antifreeze temperature off
for the defrost optimization, and a disabled source of flow or return.
"""

import asyncio
from datetime import UTC, datetime
from typing import Any, Final

from homeassistant.components.repairs import RepairsFlow, RepairsFlowResult
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er, issue_registry as ir

from .const import DOMAIN, Bus
from .coordinator import ISSUE_DEFROST_ANTIFREEZE, CanCoordinator
from .migration import ISSUE_LEGACY_STATISTICS, LegacyMigration
from .migration.statistics import Job, async_import, async_plan
from .runtime import DaikinConfigEntry
from .water import SOURCED
from .water_sources import ISSUE_SOURCE_DISABLED, source_entity_id, source_issue_id

# Errors of a write that end the repair with a text of their own.
WRITE_ERRORS: Final = frozenset(
    {
        "not_master",
        "bus_unavailable",
        "write_not_sent",
        "write_not_confirmed",
        "write_rejected",
    }
)

# Preview lines shown at most; the rest is summed up.
PREVIEW_LINES = 60


def _day(timestamp: float) -> str:
    return datetime.fromtimestamp(timestamp, UTC).date().isoformat()


def preview(jobs: list[Job]) -> str:
    """Return the jobs as Markdown list."""
    lines = [
        f"- `{job.target}` ← `{step.source}`: {step.hours} h, "
        f"{_day(step.first)} – {_day(step.last)}"
        for job in jobs
        for step in job.steps
    ]
    if len(lines) > PREVIEW_LINES:
        lines = [*lines[:PREVIEW_LINES], f"- … (+{len(lines) - PREVIEW_LINES})"]
    return "\n".join(lines)


class LegacyStatisticsFlow(RepairsFlow):
    """Show the preview and take the statistics over."""

    def __init__(self, migration: LegacyMigration) -> None:
        """Initialize the flow."""
        self.migration = migration
        self.jobs: list[Job] = []
        self._task: asyncio.Task[int] | None = None

    async def async_step_init(
        self, user_input: dict[str, str] | None = None
    ) -> RepairsFlowResult:
        """Show what will be taken over."""
        return await self.async_step_confirm()

    async def async_step_confirm(
        self, user_input: dict[str, Any] | None = None
    ) -> RepairsFlowResult:
        """Show what will be taken over."""
        if user_input is not None:
            return await self.async_step_import()
        self.jobs = await async_plan(self.hass, self.migration.pairs())
        if not self.jobs:
            return self.async_abort(reason="nothing_to_import")
        return self.async_show_form(
            step_id="confirm",
            description_placeholders={
                "count": str(len(self.jobs)),
                "hours": str(sum(len(job.rows) for job in self.jobs)),
                "preview": preview(self.jobs),
            },
        )

    async def async_step_import(
        self, user_input: dict[str, Any] | None = None
    ) -> RepairsFlowResult:
        """Write the statistics."""
        if self._task is None:
            self._task = self.hass.async_create_task(
                async_import(self.hass, self.jobs), "daikin legacy statistics"
            )
        if not self._task.done():
            return self.async_show_progress(
                step_id="import",
                progress_action="import",
                progress_task=self._task,
            )
        await self._task
        await self.migration.async_finish()
        return self.async_show_progress_done(next_step_id="done")

    async def async_step_done(
        self, user_input: dict[str, Any] | None = None
    ) -> RepairsFlowResult:
        """Finish."""
        return self.async_create_entry(data={})


class DefrostAntifreezeFlow(RepairsFlow):
    """Explain the conflict; set the antifreeze off or the optimization off."""

    def __init__(self, coordinator: CanCoordinator | None) -> None:
        """Initialize the flow."""
        self.coordinator = coordinator

    async def async_step_init(
        self, user_input: dict[str, str] | None = None
    ) -> RepairsFlowResult:
        """Offer the two ways out."""
        if self.coordinator is None:
            return self.async_abort(reason="not_loaded")
        return self.async_show_menu(
            step_id="init", menu_options=["antifreeze_off", "optimization_off"]
        )

    async def async_step_antifreeze_off(
        self, user_input: dict[str, Any] | None = None
    ) -> RepairsFlowResult:
        """Set the antifreeze temperature off once confirmed."""
        assert self.coordinator is not None
        if user_input is None:
            return self.async_show_form(step_id="antifreeze_off")
        try:
            await self.coordinator.async_set_antifreeze_off()
        except HomeAssistantError as err:
            # the known errors have their own text in the language of the user
            if err.translation_key in WRITE_ERRORS:
                return self.async_abort(
                    reason=err.translation_key,
                    description_placeholders=err.translation_placeholders,
                )
            return self.async_abort(
                reason="antifreeze_not_set",
                description_placeholders={"error": str(err)},
            )
        return self.async_create_entry(data={})

    async def async_step_optimization_off(
        self, user_input: dict[str, Any] | None = None
    ) -> RepairsFlowResult:
        """Switch the defrost optimization off; the antifreeze stays as it is."""
        assert self.coordinator is not None
        self.coordinator.async_set_optimized_defrosting(False)
        return self.async_create_entry(data={})


class SourceDisabledFlow(RepairsFlow):
    """Take the other bus as source, or enable the entity of the source again."""

    def __init__(self, entry: DaikinConfigEntry | None, name: str) -> None:
        """Initialize the flow for a measurement (tv, tr or tvbh)."""
        self.entry = entry
        self.name = name

    async def async_step_init(
        self, user_input: dict[str, str] | None = None
    ) -> RepairsFlowResult:
        """Offer the two ways."""
        if self.entry is None or self.entry.state is not ConfigEntryState.LOADED:
            return self.async_abort(reason="not_loaded")
        issue = ir.async_get(self.hass).async_get_issue(
            DOMAIN, source_issue_id(self.entry, self.name)
        )
        return self.async_show_menu(
            step_id="init",
            menu_options=["use_other", "enable_entity"],
            description_placeholders=dict(issue.translation_placeholders or {})
            if issue is not None
            else None,
        )

    async def async_step_use_other(
        self, user_input: dict[str, Any] | None = None
    ) -> RepairsFlowResult:
        """Take the other bus as source and reload."""
        entry = self.entry
        assert entry is not None and entry.runtime_data.water_display is not None
        source_key = SOURCED[self.name][0]
        bus = entry.runtime_data.water_display.sources.of(self.name)
        other = Bus.UART if bus is Bus.CAN else Bus.CAN
        self.hass.config_entries.async_update_entry(
            entry, options={**entry.options, source_key: other.value}
        )
        self.hass.config_entries.async_schedule_reload(entry.entry_id)
        return self.async_create_entry(data={})

    async def async_step_enable_entity(
        self, user_input: dict[str, Any] | None = None
    ) -> RepairsFlowResult:
        """Enable the entity of the source; Home Assistant reloads the entry."""
        entry = self.entry
        assert entry is not None and entry.runtime_data.water_display is not None
        display = entry.runtime_data.water_display
        entity_id = source_entity_id(self.hass, entry, display, self.name)
        if entity_id is not None:
            er.async_get(self.hass).async_update_entity(entity_id, disabled_by=None)
        return self.async_create_entry(data={})


async def async_create_fix_flow(
    hass: HomeAssistant, issue_id: str, data: dict[str, Any] | None
) -> RepairsFlow:
    """Create the flow of a fixable issue."""
    assert data is not None
    entry: DaikinConfigEntry | None = hass.config_entries.async_get_entry(
        str(data["entry_id"])
    )
    if issue_id.startswith(ISSUE_SOURCE_DISABLED):
        loaded = entry is not None and entry.state is ConfigEntryState.LOADED
        return SourceDisabledFlow(entry if loaded else None, str(data["name"]))
    if issue_id.startswith(ISSUE_DEFROST_ANTIFREEZE):
        if entry is None or entry.state is not ConfigEntryState.LOADED:
            return DefrostAntifreezeFlow(None)
        return DefrostAntifreezeFlow(entry.runtime_data.can)
    assert issue_id == ISSUE_LEGACY_STATISTICS
    assert entry is not None and entry.runtime_data.migration is not None
    return LegacyStatisticsFlow(entry.runtime_data.migration)
