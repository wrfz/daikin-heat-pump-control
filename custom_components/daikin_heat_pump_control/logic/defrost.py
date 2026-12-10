"""Optimized defrosting.

While the outdoor unit defrosts, the controller takes heat from the heating
circuit. In operating mode "summer" the bypass valve is open, so less heat is
taken from the floor. The optimizer switches a heating-like mode to summer when
defrosting starts and back to the remembered mode when it ends. The
remembered mode is stored, so that a restart of Home Assistant during a
defrost still returns to it: the controller only knows the summer mode set by
the optimizer.
"""

from collections.abc import Callable
from typing import Final

STANDBY: Final = "standby"
HEATING: Final = "heating"
DEFROSTING: Final = "defrosting"
HOT_WATER: Final = "hot_water"
SUMMER: Final = "summer"
HEATING_LIKE: Final = frozenset({"heating", "lowering", "automatic_1", "automatic_2"})

# Value of the antifreeze temperature the optimization needs.
ANTIFREEZE_OFF: Final = "off"


class DefrostOptimizer:
    """Decide the operating mode around a defrost cycle."""

    def __init__(
        self,
        saved: str | None = None,
        on_saved: Callable[[str], None] | None = None,
    ) -> None:
        """Initialize with the stored mode; `on_saved` stores a changed one."""
        self._saved = saved if saved in HEATING_LIKE else STANDBY
        self._on_saved = on_saved
        # Mode and state were seen together since the start or the last
        # loss of the connection.
        self.resumed = False

    @property
    def saved(self) -> str:
        """Return the mode to return to after the defrost (standby: none)."""
        return self._saved

    @saved.setter
    def saved(self, mode: str) -> None:
        if mode == self._saved:
            return
        self._saved = mode
        if self._on_saved is not None:
            self._on_saved(mode)

    def resume(self, mode: str | None, state: str | None) -> str | None:
        """Handle mode and state seen together for the first time; return the mode to set.

        Summer with a remembered mode is the optimizer's own: after a defrost
        that ended while the values were not read (restart, lost connection)
        it returns to the remembered mode; during a defrost the end does that.
        Any other mode makes the remembered one stale.
        """
        self.resumed = True
        if mode != SUMMER or self.saved not in HEATING_LIKE:
            self.saved = STANDBY
            return None
        if state == DEFROSTING:
            return None
        restored = self.saved
        self.saved = STANDBY
        return restored

    def operating_state_changed(
        self, previous: str | None, current: str | None, mode: str | None
    ) -> str | None:
        """Handle a change of the operating state; return the mode to set."""
        heating_like = mode in HEATING_LIKE
        new_mode = mode
        if current == DEFROSTING and previous in (HEATING, HOT_WATER) and heating_like:
            new_mode = SUMMER
        elif (
            previous == DEFROSTING
            and mode == SUMMER
            and self.saved in HEATING_LIKE
            and current in (HEATING, STANDBY, HOT_WATER)
        ):
            new_mode = self.saved
            self.saved = STANDBY
        if new_mode == mode:
            return None
        if current == DEFROSTING and heating_like:
            self.saved = mode or STANDBY
        return new_mode

    def operating_mode_changed(self, mode: str | None, state: str | None) -> None:
        """Forget the remembered mode when the user picks a mode outside defrosting."""
        if mode not in HEATING_LIKE and state != DEFROSTING:
            self.saved = STANDBY
