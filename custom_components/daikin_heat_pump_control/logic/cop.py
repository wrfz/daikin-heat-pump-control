"""Coefficient of performance (COP) while heating and EER while cooling.

Both are the thermal power divided by the electric power. They are only
known while the compressor runs steadily: during a defrost, with the
compressor off and for a while after a start, a defrost or a change of the
operating mode the thermal power does not belong to the electric power, so
the values are unknown, with the reason and the time a value comes again.

A short gap without the state of the compressor or the mode (a restart of
Home Assistant, a lost connection to a bridge) does not count as a stop: the
values are unknown during the gap and come back as before if the compressor
still runs in the same mode afterwards.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Any, Final

# Time after a start, a defrost or a change of the operating mode until the
# values are known again.
HOLD: Final = timedelta(minutes=10)
# Longest gap without the state of the compressor or the mode that does not
# count as a stop.
GAP: Final = timedelta(minutes=5)

COP_RAW: Final = "cop_raw"
COP: Final = "cop"
EER_RAW: Final = "eer_raw"
EER: Final = "eer"
RAW_KEYS: Final = (COP_RAW, EER_RAW)
SMOOTHED_KEYS: Final[dict[str, str]] = {COP: COP_RAW, EER: EER_RAW}
KEYS: Final = (COP_RAW, COP, EER_RAW, EER)

# Operating modes (CAN and UART) in which the heat pump heats or cools.
HEATING_MODES: Final = frozenset({"heating", "hot_water", "heating_hot_water"})
COOLING_MODES: Final = frozenset({"cooling"})
DEFROSTING: Final = "defrosting"


class Kind(StrEnum):
    """What the compressor does: heat (COP) or cool (EER)."""

    HEATING = "heating"
    COOLING = "cooling"


class Reason(StrEnum):
    """Why the values are unknown."""

    COMPRESSOR_OFF = "compressor_off"
    DEFROST = "defrost"
    MODE = "mode"
    MODE_CHANGE = "mode_change"
    START = "start"
    NO_POWER = "no_power"


@dataclass(frozen=True, slots=True)
class Phase:
    """The state of the values: known for a kind, or unknown with a reason."""

    kind: Kind | None
    reason: Reason | None = None
    valid_at: datetime | None = None


def _kind(mode: object) -> Kind | None:
    if mode in HEATING_MODES:
        return Kind.HEATING
    if mode in COOLING_MODES:
        return Kind.COOLING
    return None


class CopHold:
    """Decide when the COP and the EER are known.

    A value is known while the compressor runs in a heating or cooling mode
    and the last start, defrost or change of the operating mode is at least
    `HOLD` ago. A gap of unknown inputs up to `GAP` long is bridged.
    """

    def __init__(self, stored: object = None) -> None:
        """Start as after a start of the compressor, or from a stored state."""
        self._mode: object = None
        self._cause: Reason = Reason.START
        self._until: datetime | None = None
        # Last time the compressor was seen running in a heating or cooling mode.
        self._seen: datetime | None = None
        # Start of the current gap of unknown inputs.
        self._lost: datetime | None = None
        if isinstance(stored, dict):
            self._restore(stored)

    def _restore(self, stored: dict[str, Any]) -> None:
        mode, cause = stored.get("mode"), stored.get("cause")
        until, seen = _time(stored.get("until")), _time(stored.get("seen"))
        if (
            _kind(mode) is None
            or cause not in {reason.value for reason in Reason}
            or until is None
            or seen is None
        ):
            return
        self._mode = mode
        self._cause = Reason(cause)
        self._until = until
        self._seen = seen
        # unknown since the state was stored
        self._lost = seen

    def stored(self) -> dict[str, Any] | None:
        """Return the state to keep over a restart, None while not running."""
        if self._until is None or self._seen is None:
            return None
        return {
            "mode": self._mode,
            "cause": self._cause.value,
            "until": self._until.isoformat(),
            "seen": self._seen.isoformat(),
        }

    def key(self) -> tuple[object, ...]:
        """Return what the wait is, without the time the compressor was last seen."""
        return (self._mode, self._cause, self._until)

    def update(
        self, *, running: object, mode: object, defrost: object, now: datetime
    ) -> Phase:
        """Return the state for the current inputs."""
        if defrost is True or mode == DEFROSTING:
            return self._stop(Reason.DEFROST)
        if self._lost is not None and now - self._lost > GAP:
            # too long without the state of the compressor: wait again
            self._stop(Reason.COMPRESSOR_OFF)
        if (running is None or mode is None) and self._until is not None:
            # a short gap: unknown values, the wait goes on
            if self._lost is None:
                self._lost = now
            if now < self._until:
                return Phase(None, self._cause, self._until)
            return Phase(None)
        if running is not True:
            return self._stop(Reason.COMPRESSOR_OFF)
        kind = _kind(mode)
        if kind is None:
            return self._stop(Reason.MODE)
        self._seen = now
        self._lost = None
        if mode != self._mode or self._until is None:
            if self._mode is not None:
                self._cause = Reason.MODE_CHANGE
            self._mode = mode
            self._until = now + HOLD
        if now < self._until:
            return Phase(None, self._cause, self._until)
        return Phase(kind)

    def _stop(self, reason: Reason) -> Phase:
        """Wait again from the next valid state, caused by `reason`."""
        self._mode = None
        self._until = None
        self._seen = None
        self._lost = None
        self._cause = Reason.DEFROST if reason is Reason.DEFROST else Reason.START
        return Phase(None, reason)


def _time(value: object) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return None
    return parsed if parsed.tzinfo is not None else None


def ratio(thermal: float, electric: float, kind: Kind) -> float | None:
    """Return thermal ÷ electric power (cooling power while cooling), None if not above zero."""
    heat = thermal if kind is Kind.HEATING else -thermal
    if heat <= 0 or electric <= 0:
        return None
    return round(heat / electric, 2)
