"""Counting the defrosts of the heat pump.

A defrost starts when the heat pump enters the defrost state and is counted
on the local day of its start; its duration is added when it ends. The log
keeps the number and the duration per day (for the periods), the totals and
the last defrosts with their conditions. It is stored, so that it survives a
restart; a defrost that was running at the restart goes on, one that ended
meanwhile keeps its count but has no duration.

Defrosts before the log counted itself (`since`) are taken once from the
recorded states of the operating state (`defrost_intervals`, `add_past`).
"""

from collections.abc import Collection, Iterable
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any, Final

# Days kept for the periods: the longest is the heating season (one year).
KEEP_DAYS: Final = 400
# Defrosts kept with their conditions.
KEEP_EVENTS: Final = 200
# A defrost running longer is taken as one whose end was missed.
MAX_DURATION: Final = timedelta(minutes=30)
# First month of the heating season (July).
SEASON_MONTH: Final = 7

TODAY: Final = "today"
MONTH: Final = "month"
DAYS_30: Final = "days_30"
SEASON: Final = "season"
TOTAL: Final = "total"
PERIODS: Final = (TODAY, MONTH, DAYS_30, SEASON, TOTAL)


def season_start(day: date) -> date:
    """Return the first day of the heating season (July 1) of a day."""
    year = day.year if day.month >= SEASON_MONTH else day.year - 1
    return date(year, SEASON_MONTH, 1)


def period_start(period: str, day: date) -> date | None:
    """Return the first day of a period ending on `day`, None for the total."""
    if period == TODAY:
        return day
    if period == MONTH:
        return day.replace(day=1)
    if period == DAYS_30:
        return day - timedelta(days=29)
    if period == SEASON:
        return season_start(day)
    return None


@dataclass(frozen=True, slots=True)
class Totals:
    """Number and duration (s) of the defrosts of a period."""

    count: int = 0
    seconds: float = 0.0


@dataclass(slots=True)
class Conditions:
    """What the log records about a defrost besides its times."""

    outdoor: float | None = None
    return_temperature: float | None = None
    optimized: bool | None = None


class DefrostLog:
    """Defrosts per day, totals and the last defrosts."""

    def __init__(self, data: dict[str, Any] | None = None) -> None:
        """Initialize from stored data."""
        data = data or {}
        self.days: dict[str, list[float]] = {
            str(day): [int(value[0]), float(value[1])]
            for day, value in dict(data.get("days", {})).items()
            if isinstance(value, list) and len(value) == 2
        }
        self.total = Totals(
            int(data.get("total_count", 0)), float(data.get("total_seconds", 0.0))
        )
        self.events: list[dict[str, Any]] = [
            event for event in data.get("events", []) if isinstance(event, dict)
        ][-KEEP_EVENTS:]
        running = data.get("running")
        self.running: dict[str, Any] | None = (
            running if isinstance(running, dict) and "start" in running else None
        )
        # First time the log counted itself; the recorded states fill the time before.
        since = data.get("since")
        self.since: str | None = since if isinstance(since, str) else None
        # The recorded states were taken.
        self.imported = data.get("imported") is True

    def data(self) -> dict[str, Any]:
        """Return the data to store."""
        return {
            "days": self.days,
            "total_count": self.total.count,
            "total_seconds": self.total.seconds,
            "events": self.events,
            "running": self.running,
            "since": self.since,
            "imported": self.imported,
        }

    def update(
        self, defrosting: bool | None, now: datetime, conditions: Conditions
    ) -> bool:
        """Take the current state; return True when the log changed.

        `now` is an aware time; days are the local days of its time zone.
        """
        if defrosting is None:
            return False
        if self.since is None:
            self.since = now.isoformat()
        if defrosting:
            if self.running is not None:
                return False
            self.running = {"start": now.isoformat(), "outdoor": conditions.outdoor}
            day = now.date().isoformat()
            count, seconds = self.days.get(day, [0, 0.0])
            self.days[day] = [int(count) + 1, seconds]
            self.total = Totals(self.total.count + 1, self.total.seconds)
            self._prune(now.date())
            return True
        if self.running is None:
            return False
        start = datetime.fromisoformat(self.running["start"])
        elapsed = (now - start).total_seconds()
        duration = elapsed if 0 <= elapsed <= MAX_DURATION.total_seconds() else None
        if duration is not None:
            day = start.astimezone(now.tzinfo).date().isoformat()
            if day in self.days:
                self.days[day][1] += duration
            self.total = Totals(self.total.count, self.total.seconds + duration)
        self.events.append(
            {
                "start": self.running["start"],
                "seconds": duration,
                "outdoor": self.running.get("outdoor"),
                "return_temperature": conditions.return_temperature,
                "optimized": conditions.optimized,
            }
        )
        del self.events[:-KEEP_EVENTS]
        self.running = None
        return True

    def add_past(
        self, defrosts: Iterable[tuple[datetime, datetime | None]], today: date
    ) -> int:
        """Add defrosts (start, end) from before the log counted itself; return how many.

        Days are the local days of the times. Defrosts at or after `since`
        are left out: the log has them.
        """
        since = datetime.fromisoformat(self.since) if self.since else None
        added: list[dict[str, Any]] = []
        for start, end in defrosts:
            if since is not None and start >= since:
                continue
            elapsed = None if end is None else (end - start).total_seconds()
            duration = (
                elapsed
                if elapsed is not None and 0 <= elapsed <= MAX_DURATION.total_seconds()
                else None
            )
            day = start.date().isoformat()
            count, seconds = self.days.get(day, [0, 0.0])
            self.days[day] = [int(count) + 1, seconds + (duration or 0.0)]
            self.total = Totals(
                self.total.count + 1, self.total.seconds + (duration or 0.0)
            )
            added.append(
                {
                    "start": start.isoformat(),
                    "seconds": duration,
                    "outdoor": None,
                    "return_temperature": None,
                    "optimized": None,
                }
            )
        self.events = sorted(
            [*added, *self.events],
            key=lambda event: datetime.fromisoformat(event["start"]),
        )[-KEEP_EVENTS:]
        self.imported = True
        self._prune(today)
        return len(added)

    def _prune(self, today: date) -> None:
        oldest = (today - timedelta(days=KEEP_DAYS)).isoformat()
        for day in [day for day in self.days if day < oldest]:
            del self.days[day]

    def totals(self, period: str, today: date) -> Totals:
        """Return the number and duration of the defrosts of a period."""
        start = period_start(period, today)
        if start is None:
            return self.total
        first, last = start.isoformat(), today.isoformat()
        count, seconds = 0, 0.0
        for day, (day_count, day_seconds) in self.days.items():
            if first <= day <= last:
                count += int(day_count)
                seconds += day_seconds
        return Totals(count, seconds)

    def daily(self, today: date, days: int) -> list[dict[str, Any]]:
        """Return the number and duration of each of the last `days` days, oldest first."""
        result = []
        for offset in range(days - 1, -1, -1):
            day = (today - timedelta(days=offset)).isoformat()
            count, seconds = self.days.get(day, [0, 0.0])
            result.append({"date": day, "count": int(count), "seconds": seconds})
        return result

    @property
    def last(self) -> dict[str, Any] | None:
        """Return the last finished defrost."""
        return self.events[-1] if self.events else None


def defrost_intervals(
    states: Iterable[tuple[datetime, str]], defrosting: Collection[str]
) -> list[tuple[datetime, datetime | None]]:
    """Return start and end of each defrost in recorded states, oldest first.

    A state in `defrosting` starts a defrost, any other known state ends it;
    unknown and unavailable change nothing. A defrost still running at the end
    has no end.
    """
    intervals: list[tuple[datetime, datetime | None]] = []
    start: datetime | None = None
    for time, state in sorted(states, key=lambda item: item[0]):
        if state in ("unknown", "unavailable", ""):
            continue
        if state in defrosting:
            if start is None:
                start = time
        elif start is not None:
            intervals.append((start, time))
            start = None
    if start is not None:
        intervals.append((start, None))
    return intervals
