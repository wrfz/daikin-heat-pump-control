"""Polling of the RoCon registers and the queue of writes.

Times are milliseconds of the ESP clock (extended to a monotonic counter), so
intervals and timeouts do not depend on the delay of the exchange with the
bridge. Only one request is open at a time; the bridge itself waits for the
bus to be quiet before it sends a frame.

Writes and raw frames wait in a queue and go before the polling. A write is
handed to the bridge together with a read of the same register; the answer
to that read, received after the write was sent, confirms the write.

After the queue: the values asked for once (`read_once`), then what is
missing and visible (values while a dashboard is shown, registers of the shown
time programs, in turn), then the values never asked, then the missing
registers of the other time programs, then the values that are due.

Passive values are not polled: frames that carry them are decoded, and they
are read only when asked for once.
"""

from collections import deque
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
import logging
from typing import Any, Final, Protocol

from ..bridge.protocol import CanFrame
from .protocol import (
    FRAME_LENGTH,
    LONG_REGISTER,
    OWN_ID,
    Kind,
    frame_kind,
    read_frame,
    register_of,
)
from .table import CanValue, Decoded

_LOGGER = logging.getLogger(__name__)

REQUEST_TIMEOUT_MS: Final = 3000
RAW: Final = "raw"
# A passive value asked for once and not answered is asked again after this.
ONCE_RETRY_MS: Final = 10_000
# Key of the requests of further registers (ExtraReads).
EXTRA: Final = "extra"


@dataclass(frozen=True, slots=True, kw_only=True)
class Outcome:
    """Result of a write or of a raw frame."""

    # True once the bridge reported the (write or raw) frame as sent.
    sent: bool
    # The answer: the read-back frame of a write, or the answer to a raw read.
    answer: CanFrame | None = None
    # The read-back value of a write; None if it was not plausible.
    decoded: Decoded | None = None


type Done = Callable[[Outcome], None]
# Called with the key of a request without answer and whether it was a write.
type LostListener = Callable[[str, bool], None]


class ExtraReads(Protocol):
    """Further registers read one at a time (the time programs)."""

    def pending(self, visible: bool) -> bool:
        """Return True if a register of a (not) visible source is missing."""

    def take(self, visible: bool) -> bytes | None:
        """Return the read request of the next missing register and note it."""

    def done(self, answered: bool) -> None:
        """Take the outcome of the noted register (its answer came as frame)."""

    def cancel(self) -> None:
        """Forget the noted register; it stays missing."""


@dataclass(slots=True)
class _Slot:
    value: CanValue
    # None: passive, read only when asked for once.
    interval_ms: int | None
    last_answer: int | None = None
    last_request: int | None = None
    answers: int = 0
    lost: int = 0
    lost_logged: bool = False

    @property
    def last_activity(self) -> int | None:
        times = [t for t in (self.last_answer, self.last_request) if t is not None]
        return max(times) if times else None


@dataclass(slots=True, eq=False)
class Job:
    """A queued write or raw frame."""

    key: str
    frames: tuple[CanFrame, ...]
    done: Done
    # The frame of kind write that is counted when it is sent.
    write: CanFrame | None = None
    # Writes: the value read back. Raw reads: the register of the answer.
    slot: _Slot | None = None
    answer_register: tuple[int, ...] | None = None
    cancelled: bool = False

    def cancel(self) -> None:
        """Do not report the outcome; a job not handed over yet is dropped."""
        self.cancelled = True


@dataclass(slots=True)
class _OpenRequest:
    # Sending this frame starts the timeout.
    frame: CanFrame
    handed_at: int
    slot: _Slot | None = None
    job: Job | None = None
    sent_at: int | None = None
    written_at: int | None = None


@dataclass(slots=True)
class _Counters:
    requests: int = 0
    unhandled: int = 0
    writes: int = 0
    write_failures: int = 0
    raw: int = 0


def _raw_register(data: bytes) -> tuple[int, ...] | None:
    """Return the register of a raw frame, or None if it carries none."""
    if len(data) < 3 or (data[2] == LONG_REGISTER and len(data) < 5):
        return None
    return register_of(data)


class CanScheduler:
    """Decide which frame to send next and assign received frames."""

    def __init__(
        self,
        values: Iterable[CanValue],
        intervals: Mapping[str, float],
        *,
        passive: Iterable[CanValue] = (),
        timeout_ms: int = REQUEST_TIMEOUT_MS,
    ) -> None:
        """Initialize the scheduler with the values to poll and their intervals in s.

        `passive` values are not polled (see `read_once`).
        """
        self._timeout_ms = timeout_ms
        self._slots: dict[str, _Slot] = {
            value.key: _Slot(value, round(intervals[value.key] * 1000))
            for value in values
        }
        self._passive: dict[str, _Slot] = {
            value.key: _Slot(value, None)
            for value in passive
            if value.key not in self._slots
        }
        # passive values to read once, in the order asked
        self._once: list[_Slot] = []
        self._by_address: dict[tuple[int, ...], list[_Slot]] = {}
        for slot in (*self._slots.values(), *self._passive.values()):
            self._by_address.setdefault(slot.value.register.address, []).append(slot)
        self._open: _OpenRequest | None = None
        self._jobs: deque[Job] = deque()
        self._counters = _Counters()
        self.on_lost: LostListener | None = None
        self.extra: ExtraReads | None = None
        # True while a dashboard is shown somewhere.
        self.dashboard_visible = False
        self._turn = False

    @property
    def keys(self) -> list[str]:
        """Return the keys of the polled values."""
        return list(self._slots)

    @property
    def passive_keys(self) -> list[str]:
        """Return the keys of the values that are not polled."""
        return list(self._passive)

    def knows(self, key: str) -> bool:
        """Return True for a polled or passive value (it can be written)."""
        return key in self._slots or key in self._passive

    def read_once(self, keys: Iterable[str]) -> None:
        """Ask for passive values once; a lost request is asked again (10 s later).

        A value stays asked for until it answers or `forget_once` drops it.
        """
        for key in keys:
            slot = self._passive.get(key)
            if slot is not None and slot not in self._once:
                self._once.append(slot)

    def forget_once(self, keys: Iterable[str]) -> None:
        """Stop asking for passive values."""
        drop = set(keys)
        self._once = [slot for slot in self._once if slot.value.key not in drop]

    @property
    def unhandled(self) -> int:
        """Return the number of received frames that carried no polled value."""
        return self._counters.unhandled

    @property
    def requests(self) -> int:
        """Return the number of read requests handed to the bridge."""
        return self._counters.requests

    @property
    def catching_up(self) -> bool:
        """Return True while a request is open and values or queued jobs wait.

        Waiting values were never answered nor lost.
        """
        if self._open is None:
            return False
        extra = self.extra
        return (
            self._open.job is not None
            or any(not job.cancelled for job in self._jobs)
            or bool(self._once)
            or any(
                slot.answers == 0 and slot.lost == 0 for slot in self._slots.values()
            )
            or (extra is not None and (extra.pending(True) or extra.pending(False)))
        )

    def interval_ms(self, key: str) -> int:
        """Return the polling interval of a value."""
        interval = self._slots[key].interval_ms
        assert interval is not None
        return interval

    def reset(self) -> None:
        """Forget all times and fail all writes, e.g. after the connection was lost."""
        self.release("the bus is unavailable")
        for slot in (*self._slots.values(), *self._passive.values()):
            slot.last_answer = None
            slot.last_request = None

    def release(self, reason: str) -> None:
        """Drop the open request and fail all writes; keep the times.

        Used when another instance became the master: it polls from now on,
        and the answers keep coming.
        """
        outcomes = [(job, Outcome(sent=False)) for job in self._jobs]
        self._jobs.clear()
        if (
            (request := self._open) is not None
            and request.job is not None
            and request.job.key == EXTRA
        ):
            if self.extra is not None:
                self.extra.cancel()
        elif request is not None and request.job is not None:
            sent = request.written_at is not None or (
                request.job.write is None and request.sent_at is not None
            )
            outcomes.insert(0, (request.job, Outcome(sent=sent)))
        self._open = None
        if dropped := [item for item in outcomes if not item[0].cancelled]:
            _LOGGER.warning(
                "Dropped %d CAN write(s) because %s: %s",
                len(dropped),
                reason,
                ", ".join(job.key for job, _ in dropped),
            )
            for job, outcome in dropped:
                self._finish(job, outcome)

    # ------------------------------------------------------------- requests

    def request_write(self, key: str, data: bytes, done: Done) -> Job:
        """Queue a write of a polled or passive value; `done` gets the read-back."""
        slot = self._slots.get(key) or self._passive[key]
        write = CanFrame(can_id=OWN_ID, data=data)
        job = Job(
            key=key,
            frames=(write, read_frame(slot.value.command)),
            done=done,
            write=write,
            slot=slot,
        )
        self._jobs.append(job)
        return job

    def request_raw(self, data: bytes, done: Done, key: str = RAW) -> Job:
        """Queue a raw frame; `done` gets the first answer to a read request.

        `key` names a written frame in the count of the writes.
        """
        frame = CanFrame(can_id=OWN_ID, data=data)
        register = _raw_register(data)
        is_read = register is not None and frame_kind(data) == Kind.READ
        job = Job(
            key=key,
            frames=(frame,),
            done=done,
            write=frame if frame_kind(data) == Kind.WRITE else None,
            answer_register=register if is_read else None,
        )
        self._jobs.append(job)
        return job

    def _finish(self, job: Job, outcome: Outcome) -> None:
        if not job.cancelled:
            job.done(outcome)

    # -------------------------------------------------------------- frames

    def handle_sent(self, timestamp: int, frame: CanFrame) -> str | None:
        """Record a frame the bridge sent; return the key if it was a write."""
        request = self._open
        if request is None:
            return None
        job = request.job
        if (
            job is not None
            and job.write is not None
            and request.written_at is None
            and frame == job.write
        ):
            request.written_at = timestamp
            self._counters.writes += 1
            if job.slot is None and job.answer_register is None:
                # Raw frame without answer: done once it is on the bus.
                self._open = None
                self._finish(job, Outcome(sent=True))
            return job.key
        if request.sent_at is None and frame == request.frame:
            request.sent_at = timestamp
            if job is not None and job.slot is None and job.answer_register is None:
                self._open = None
                self._finish(job, Outcome(sent=True))
        return None

    def handle_frame(
        self, timestamp: int, frame: CanFrame
    ) -> tuple[CanValue, Decoded | None] | None:
        """Assign a received frame to a value and decode it.

        Returns None for frames that carry none of the polled values. The
        decoded value is None if it is not plausible; the frame still counts
        as answer.
        """
        self._match_raw(frame)
        if len(frame.data) < FRAME_LENGTH:
            return None
        for slot in self._by_address.get(register_of(frame.data), ()):
            if not slot.value.register.accepts(frame):
                continue
            slot.last_answer = timestamp
            slot.answers += 1
            if slot in self._once:
                self._once.remove(slot)
            if slot.lost_logged:
                _LOGGER.info("CAN value %s answers again", slot.value.key)
                slot.lost_logged = False
            decoded = slot.value.decode(frame.data)
            self._match_slot(slot, timestamp, frame, decoded)
            return slot.value, decoded
        self._counters.unhandled += 1
        return None

    def _match_raw(self, frame: CanFrame) -> None:
        request = self._open
        if (
            request is None
            or (job := request.job) is None
            or job.answer_register is None
            or frame.can_id == OWN_ID
            or len(frame.data) < 3
            or frame_kind(frame.data) != Kind.ANSWER
            or _raw_register(frame.data) != job.answer_register
        ):
            return
        self._open = None
        self._finish(job, Outcome(sent=True, answer=frame))

    def _match_slot(
        self, slot: _Slot, timestamp: int, frame: CanFrame, decoded: Decoded | None
    ) -> None:
        request = self._open
        if request is None or request.slot is not slot:
            return
        job = request.job
        if job is None:
            self._open = None
            return
        if request.written_at is None or timestamp < request.written_at:
            # Heard before the write reached the bus: not the read-back.
            return
        self._open = None
        self._finish(job, Outcome(sent=True, answer=frame, decoded=decoded))

    # ------------------------------------------------------------ planning

    def next_request(self, now: int) -> list[CanFrame]:
        """Return the frames to hand to the bridge; empty while one is open."""
        if (request := self._open) is not None:
            started = (
                request.sent_at if request.sent_at is not None else request.handed_at
            )
            if now - started < self._timeout_ms:
                return []
            self._request_lost(request)
        while self._jobs:
            job = self._jobs.popleft()
            if job.cancelled:
                continue
            return self._start_job(job, now)
        for once in self._once:
            if once.last_request is None or now - once.last_request >= ONCE_RETRY_MS:
                return self._start_slot(once, now)
        extra = self.extra
        missing = self._never_asked()
        dashboard = self.dashboard_visible and missing is not None
        programs = extra is not None and extra.pending(True)
        if dashboard and programs:
            # both shown: in turn
            self._turn = not self._turn
            dashboard = self._turn
        if dashboard or (not programs and missing is not None):
            assert missing is not None
            return self._start_slot(missing, now)
        if extra is not None and (data := extra.take(programs)) is not None:
            return self._start_extra(extra, data, now)
        slot = self._most_overdue(now)
        if slot is None:
            return []
        return self._start_slot(slot, now)

    def _start_slot(self, slot: _Slot, now: int) -> list[CanFrame]:
        frame = read_frame(slot.value.command)
        slot.last_request = now
        self._open = _OpenRequest(frame, now, slot=slot)
        self._counters.requests += 1
        return [frame]

    def _start_extra(self, extra: ExtraReads, data: bytes, now: int) -> list[CanFrame]:
        frame = CanFrame(can_id=OWN_ID, data=data)
        job = Job(
            key=EXTRA,
            frames=(frame,),
            done=lambda outcome: extra.done(outcome.answer is not None),
            answer_register=_raw_register(data),
        )
        return self._start_job(job, now)

    def _never_asked(self) -> _Slot | None:
        for slot in self._slots.values():
            if slot.last_activity is None:
                return slot
        return None

    def _start_job(self, job: Job, now: int) -> list[CanFrame]:
        if job.slot is not None:
            job.slot.last_request = now
            self._counters.requests += 1
        else:
            self._counters.raw += 1
        self._open = _OpenRequest(job.frames[-1], now, slot=job.slot, job=job)
        return list(job.frames)

    def _request_lost(self, request: _OpenRequest) -> None:
        self._open = None
        if self.on_lost is not None:
            if (job := request.job) is not None:
                self.on_lost(job.key, job.slot is not None)
            elif request.slot is not None:
                self.on_lost(request.slot.value.key, False)
        if (job := request.job) is not None:
            if job.slot is not None:
                self._counters.write_failures += 1
                _LOGGER.warning("No read-back of the written CAN value %s", job.key)
            sent = request.written_at if job.write is not None else request.sent_at
            self._finish(job, Outcome(sent=sent is not None))
        if (slot := request.slot) is None:
            return
        slot.lost += 1
        if not slot.lost_logged:
            _LOGGER.warning(
                "No answer from the heat pump for %s (%s)",
                slot.value.key,
                slot.value.register,
            )
            slot.lost_logged = True
        else:
            _LOGGER.debug("Still no answer for %s", slot.value.key)

    def _most_overdue(self, now: int) -> _Slot | None:
        best: _Slot | None = None
        best_overdue = 0
        for slot in self._slots.values():
            last = slot.last_activity
            if last is None:
                # Never asked: in table order before everything else.
                return slot
            assert slot.interval_ms is not None
            overdue = now - last - slot.interval_ms
            if overdue > 0 and (best is None or overdue > best_overdue):
                best, best_overdue = slot, overdue
        return best

    def diagnostics(self) -> dict[str, Any]:
        """Return the state of the scheduler."""
        request = self._open
        counters = self._counters
        return {
            "requests": counters.requests,
            "unhandled_frames": counters.unhandled,
            "writes": counters.writes,
            "write_failures": counters.write_failures,
            "raw_frames": counters.raw,
            "queued": [job.key for job in self._jobs if not job.cancelled],
            "open_request": None
            if request is None
            else {
                "key": request.job.key
                if request.job is not None
                else request.slot.value.key
                if request.slot is not None
                else None,
                "handed_at": request.handed_at,
                "sent_at": request.sent_at,
            },
            "values": {
                key: {
                    "interval_ms": slot.interval_ms,
                    "last_answer": slot.last_answer,
                    "answers": slot.answers,
                    "lost": slot.lost,
                }
                for key, slot in self._slots.items()
            },
            "passive": {
                key: {"answers": slot.answers, "lost": slot.lost}
                for key, slot in self._passive.items()
            },
            "read_once": [slot.value.key for slot in self._once],
        }
