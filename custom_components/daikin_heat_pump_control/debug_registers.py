"""Register history of the debugger: the raw payloads of the logged frames.

For the register tab the data store keeps, per register, the changes of its
payload (time, bytes) from the logged lines. UART registers are the answers
(I: `40 RR LL … CS`, S: `RR … CS`) without head and checksum; CAN registers
are the answer and write frames per sender (CAN ID) and register address,
the payload the bytes after the address. Read requests do not count.
Decoding is left to the browser; the overview tells per byte how it changed
and whether the table of the integration decodes it already.
"""

from array import array
from bisect import bisect_right
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
import itertools
from typing import Any, Final

from .can.protocol import FRAME_LENGTH, LONG_REGISTER, Kind, frame_kind
from .can.table import CAN_VALUES
from .const import Bus
from .debug import Line
from .uart.table import outdoor_unit, unit_values
from .uart_coordinator import resolve_protocol

# Start of the first frame byte of an I answer.
I_HEAD: Final = 0x40
# Changes sent for one register at most; more are thinned evenly.
MAX_RAW_POINTS: Final = 20000


@dataclass(slots=True)
class RegisterHistory:
    """The payload changes of one register, oldest first."""

    id: str
    bus: str
    register: str
    source: str | None = None
    times: array[int] = field(default_factory=lambda: array("q"))
    payloads: list[bytes] = field(default_factory=list)

    def add(self, at: int, payload: bytes) -> None:
        """Add a payload if it differs from the last one."""
        if self.payloads and self.payloads[-1] == payload:
            return
        self.times.append(at)
        self.payloads.append(payload)

    def trim(self, before: int) -> None:
        """Drop the changes before `before`; the payload then in force stays."""
        index = bisect_right(self.times, before) - 1
        if index > 0:
            del self.times[:index]
            del self.payloads[:index]

    def window(self, start: int | None, end: int | None) -> tuple[int, int]:
        """Return the index range of the changes in force within a time span.

        The change in force at `start` counts.
        """
        first = 0 if start is None else max(0, bisect_right(self.times, start) - 1)
        last = len(self.times) if end is None else bisect_right(self.times, end)
        return first, last


def _uart(data: bytes) -> tuple[str, bytes] | None:
    """Return register and payload of a UART answer, None for other frames."""
    if len(data) >= 4 and data[0] == I_HEAD:
        return f"{data[1]:02X}", data[3:-1]
    if len(data) >= 3 and data[0] != I_HEAD:
        return f"{data[0]:02X}", data[1:-1]
    return None


def _can(data: bytes) -> tuple[str, bytes] | None:
    """Return register and payload of a CAN answer or write, None otherwise."""
    if len(data) != FRAME_LENGTH or frame_kind(data) not in (Kind.ANSWER, Kind.WRITE):
        return None
    if data[2] == LONG_REGISTER:
        return f"FA {data[3]:02X} {data[4]:02X}", data[5:]
    return f"{data[2]:02X}", data[3:]


def register_id(bus: str, register: str, source: str | None) -> str:
    """Return the id of a register: `uart.61`, `can.180.FA069C`."""
    compact = register.replace(" ", "")
    return f"{bus}.{source}.{compact}" if source else f"{bus}.{compact}"


class Registers:
    """The register histories of the logged lines."""

    def __init__(self) -> None:
        """Initialize empty."""
        self.history: dict[str, RegisterHistory] = {}

    def add_line(self, line: Line) -> None:
        """Take the payload of a received frame."""
        if line.get("dir") != "rx" or not isinstance(text := line.get("data"), str):
            return
        try:
            data = bytes.fromhex(text)
        except ValueError:
            return
        bus = line.get("bus")
        source: str | None = None
        if bus == Bus.UART:
            parsed = _uart(data)
        elif bus == Bus.CAN:
            parsed = _can(data)
            source = str(line.get("can_id") or "") or None
        else:
            return
        if parsed is None:
            return
        register, payload = parsed
        register_key = register_id(str(bus), register, source)
        history = self.history.get(register_key)
        if history is None:
            history = self.history[register_key] = RegisterHistory(
                id=register_key, bus=str(bus), register=register, source=source
            )
        history.add(int(line["time"]), payload)

    def trim(self, before: int) -> None:
        """Drop the changes before `before`."""
        for history in self.history.values():
            history.trim(before)

    def overview(
        self,
        start: int | None,
        end: int | None,
        known: Mapping[str, set[int]],
    ) -> list[dict[str, Any]]:
        """Return per register its changes and per byte how it changed."""
        result: list[dict[str, Any]] = []
        for history in sorted(
            self.history.values(), key=lambda item: (item.bus, item.id)
        ):
            first, last = history.window(start, end)
            payloads = history.payloads[first:last]
            if not payloads:
                continue
            length = max(len(payload) for payload in payloads)
            known_bytes = known.get(history.id, set())
            columns: list[dict[str, Any]] = []
            for index in range(length):
                values = [
                    payload[index] for payload in payloads if index < len(payload)
                ]
                changes = sum(
                    1 for before, after in itertools.pairwise(values) if before != after
                )
                columns.append(
                    {
                        "index": index,
                        "distinct": len(set(values)),
                        "min": min(values),
                        "max": max(values),
                        "changes": changes,
                        "known": index in known_bytes,
                    }
                )
            result.append(
                {
                    "id": history.id,
                    "bus": history.bus,
                    "source": history.source,
                    "register": history.register,
                    "changes": len(payloads) - 1,
                    "length": length,
                    "bytes": columns,
                }
            )
        return result

    def raw(self, register: str, start: int | None, end: int | None) -> list[list[Any]]:
        """Return the payload changes of a register in a time span as [time, hex].

        More than `MAX_RAW_POINTS` changes are thinned evenly; the last one
        stays.
        """
        history = self.history.get(register)
        if history is None:
            return []
        first, last = history.window(start, end)
        indexes: Iterable[int] = range(first, last)
        count = last - first
        if count > MAX_RAW_POINTS:
            step = count / MAX_RAW_POINTS
            picked = {first + int(i * step) for i in range(MAX_RAW_POINTS)}
            picked.add(last - 1)
            indexes = sorted(picked)
        return [
            [history.times[i], history.payloads[i].hex(" ").upper()] for i in indexes
        ]


def known_bytes(head: Mapping[str, Any] | None) -> dict[str, set[int]]:
    """Return per register id the payload bytes the table of the integration decodes.

    UART after the outdoor unit and the protocol of the head, CAN after the
    responder and the register address of the table values.
    """
    known: dict[str, set[int]] = {}
    for value in CAN_VALUES:
        address = value.register.address
        if address[0] == LONG_REGISTER:
            register = " ".join(f"{byte:02X}" for byte in address)
            start = 5
        else:
            register = f"{address[0]:02X}"
            start = 3
        key = register_id(Bus.CAN, register, f"{value.responder:X}")
        known.setdefault(key, set()).update(
            range(value.offset - start, value.offset - start + value.size)
        )
    if head:
        protocol, _ = resolve_protocol(
            head.get("uart_protocol"),
            head.get("uart_detected_protocol"),
            head.get("indoor_unit_protocol"),
        )
        if protocol is not None:
            unit = outdoor_unit(head.get("outdoor_unit"))
            for active in unit_values(unit, protocol).values():
                layout = active.layout
                key = register_id(Bus.UART, f"{layout.register:02X}", None)
                known.setdefault(key, set()).update(
                    range(layout.offset, layout.offset + layout.size)
                )
    return known
