"""Coefficient of performance (COP) while heating and EER while cooling.

Both are the thermal power divided by the electric power. They are only
known while the compressor runs steadily: during a defrost, with the
compressor off and for a while after a start, a defrost or a change of the
operating mode the thermal power does not belong to the electric power, so
the values are unknown, with the reason and the time a value comes again.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Final

# Time after a start, a defrost or a change of the operating mode until the
# values are known again.
HOLD: Final = timedelta(minutes=10)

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
    `HOLD` ago.
    """

    def __init__(self) -> None:
        """Start as after a start of the compressor."""
        self._mode: object = None
        self._cause: Reason = Reason.START
        self._until: datetime | None = None

    def update(
        self, *, running: object, mode: object, defrost: object, now: datetime
    ) -> Phase:
        """Return the state for the current inputs."""
        if defrost is True or mode == DEFROSTING:
            return self._stop(Reason.DEFROST)
        if running is not True:
            return self._stop(Reason.COMPRESSOR_OFF)
        kind = _kind(mode)
        if kind is None:
            return self._stop(Reason.MODE)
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
        self._cause = Reason.DEFROST if reason is Reason.DEFROST else Reason.START
        return Phase(None, reason)


def ratio(thermal: float, electric: float, kind: Kind) -> float | None:
    """Return thermal ÷ electric power (cooling power while cooling), None if not above zero."""
    heat = thermal if kind is Kind.HEATING else -thermal
    if heat <= 0 or electric <= 0:
        return None
    return round(heat / electric, 2)
