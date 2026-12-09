"""Time programs of the RoCon controller: registers, coding and checks.

Each program holds three switching cycles per weekday. A register `FA PP xy`
carries one cycle: `PP` is the program, `x` the day (1-7 Monday-Sunday) or a
block of days (8 Monday-Friday, 9 Saturday-Sunday, A Monday-Sunday) and `y`
the cycle (0-2). Its two data bytes are start and end in quarter hours since
midnight (96 is 24:00); `80 80` is an empty cycle, `80 00` a program the
controller does not have. Reading a block gives the cycle of its first day;
writing a block sets all its days. Heating circuit programs belong to the node
0x300, the others to the controller 0x180.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Final

LONG_REGISTER: Final = 0xFA
READ: Final = 1
WRITE: Final = 0
ANSWER: Final = 2

QUARTERS_PER_DAY: Final = 96
EMPTY: Final = 0x80
MISSING: Final = bytes((0x80, 0x00))
CYCLES: Final = 3
DAYS: Final = 7

# A cycle: start and end in quarter hours, or None while it is empty.
type Cycle = tuple[int, int] | None
type DayCycles = tuple[Cycle, Cycle, Cycle]


@dataclass(frozen=True, slots=True)
class Program:
    """A time program of the controller."""

    key: str
    block: int
    node: int


PROGRAMS: Final[dict[str, Program]] = {
    program.key: program
    for program in (
        Program("heating_1", 0x14, 0x300),
        Program("heating_2", 0x15, 0x300),
        Program("hot_water_1", 0x17, 0x180),
        Program("hot_water_2", 0x18, 0x180),
        Program("circulation", 0x1A, 0x180),
    )
}
PROGRAMS_BY_BLOCK: Final = {program.block: program for program in PROGRAMS.values()}

DAY_KEYS: Final = (
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
)

# Days to write (keys of the action) and the day code of the register.
DAY_CODES: Final[dict[str, int]] = {
    **{key: index + 1 for index, key in enumerate(DAY_KEYS)},
    "mon_fri": 8,
    "sat_sun": 9,
    "mon_sun": 10,
}

# Days (1-7) a day code stands for.
CODE_DAYS: Final[dict[int, tuple[int, ...]]] = {
    **{day: (day,) for day in range(1, DAYS + 1)},
    8: (1, 2, 3, 4, 5),
    9: (6, 7),
    10: tuple(range(1, DAYS + 1)),
}


class InvalidCycles(ValueError):
    """Cycles the controller does not take; the code tells why."""

    def __init__(self, code: str, value: str = "") -> None:
        """Initialize with the reason and the offending value."""
        super().__init__(code, value)
        self.code = code
        self.value = value


def byte0(node: int, kind: int) -> int:
    """Return byte 0 of a frame to a node of the given kind."""
    return ((node // 0x80) << 4) | kind


def frame(program: Program, day: int, cycle: int, kind: int, value: bytes) -> bytes:
    """Return the seven bytes of a frame of a cycle register."""
    address = (day << 4) | cycle
    return bytes(
        (byte0(program.node, kind), 0x00, LONG_REGISTER, program.block, address)
    ) + bytes(value)


def read_frame(program: Program, day: int, cycle: int) -> bytes:
    """Return the read request of a cycle."""
    return frame(program, day, cycle, READ, b"\x00\x00")


def write_frame(program: Program, day: int, cycle_index: int, cycle: Cycle) -> bytes:
    """Return the write of a cycle."""
    return frame(program, day, cycle_index, WRITE, encode(cycle))


def encode(cycle: Cycle) -> bytes:
    """Return the two data bytes of a cycle."""
    if cycle is None:
        return bytes((EMPTY, EMPTY))
    return bytes(cycle)


def decode(value: bytes) -> Cycle:
    """Return the cycle of two data bytes; an empty or invalid one is None."""
    start, end = value[0], value[1]
    if start >= EMPTY or end >= EMPTY:
        return None
    return (start, end)


@dataclass(frozen=True, slots=True)
class CycleFrame:
    """A cycle carried by a frame of a time program register."""

    program: Program
    day: int
    cycle: int
    value: bytes

    @property
    def missing(self) -> bool:
        """Return True if the controller does not have the program."""
        return self.value == MISSING


def parse(data: bytes) -> CycleFrame | None:
    """Return the cycle of a frame, None for frames of other registers."""
    if len(data) < 7 or data[2] != LONG_REGISTER:
        return None
    program = PROGRAMS_BY_BLOCK.get(data[3])
    day, cycle = data[4] >> 4, data[4] & 0x0F
    if program is None or day not in CODE_DAYS or cycle >= CYCLES:
        return None
    return CycleFrame(program, day, cycle, bytes(data[5:7]))


def parse_time(text: str) -> int:
    """Return the quarter hours of a time "HH:MM" on the 15 minute grid."""
    try:
        hours, minutes = (int(part) for part in text.split(":"))
    except ValueError:
        raise InvalidCycles("time_program_invalid_time", text) from None
    quarters, rest = divmod(hours * 60 + minutes, 15)
    if rest or not 0 <= quarters <= QUARTERS_PER_DAY or not 0 <= minutes < 60:
        raise InvalidCycles("time_program_invalid_time", text)
    return quarters


def format_time(quarters: int) -> str:
    """Return the time "HH:MM" of quarter hours (96 is 24:00)."""
    hours, rest = divmod(quarters, 4)
    return f"{hours:02d}:{rest * 15:02d}"


def format_cycle(cycle: Cycle) -> str | None:
    """Return a cycle as start and end joined by an en dash, None if it is empty."""
    if cycle is None:
        return None
    return f"{format_time(cycle[0])}–{format_time(cycle[1])}"


def check(cycles: Sequence[Cycle]) -> DayCycles:
    """Return three cycles as the control panel takes them.

    Start before end, the used cycles in order without overlap (an end may be
    the next start); empty cycles may stand between used ones.
    """
    if len(cycles) != CYCLES:
        raise InvalidCycles("time_program_cycle_count")
    previous_end = 0
    for cycle in cycles:
        if cycle is None:
            continue
        start, end = cycle
        if not 0 <= start < end <= QUARTERS_PER_DAY:
            raise InvalidCycles("time_program_order", format_cycle(cycle) or "")
        if start < previous_end:
            raise InvalidCycles("time_program_overlap", format_cycle(cycle) or "")
        previous_end = end
    first, second, third = cycles
    return (first, second, third)


def running(cycles: DayCycles, minute: int) -> bool:
    """Return True if a cycle runs at a minute of the day."""
    return any(
        cycle is not None and cycle[0] * 15 <= minute < cycle[1] * 15
        for cycle in cycles
    )
