"""State of the UART values and their distribution to the entities."""

from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass
import logging
from typing import TYPE_CHECKING, Any, Final

from homeassistant.core import CALLBACK_TYPE, HassJob, HomeAssistant, callback
from homeassistant.helpers.event import async_call_later
from homeassistant.util import dt as dt_util

from .bridge.node import UartChannel
from .bridge.protocol import UartExchangeResult
from .const import DOMAIN, Bus, UartProtocol
from .debug import (
    RX,
    TX,
    BusLog,
    LineBuilder,
    entity_name_key,
    format_state,
    value_entry,
)
from .logic.derived import WindowMax
from .logic.pressure_roles import (
    INPUTS as ROLE_INPUTS,
    PRESSURE,
    ROLE_KEYS,
    PressureRoles,
)
from .logic.refrigerant import (
    CIRCUIT_TRIGGERS,
    DISCHARGE,
    INPUTS as CIRCUIT_INPUTS,
    LIQUID,
    SATURATION,
    STATE_TRIGGERS,
    SUBCOOLING,
    SUPERHEAT,
    CircuitValues,
    RefrigerantCircuit,
)
from .storage import SurveyStorage
from .uart.protocol import (
    I_PROBE_REGISTER,
    Detection,
    EventKind,
    Frame,
    FrameParser,
    Protocol,
    ProtocolDetector,
    recognise,
)
from .uart.scheduler import FAILED_INTERVAL_MS, UartScheduler
from .uart.survey import RegisterSurvey, SurveyEntry
from .uart.table import (
    ActiveValue,
    OutdoorUnit,
    Platform,
    PressureSide,
    StateValue,
    Status,
    decode,
    unit_values,
)

if TYPE_CHECKING:
    from .water import WaterSide

_LOGGER = logging.getLogger(__name__)

# Poll the bridge this often while an answer is expected.
ANSWER_POLL_INTERVAL: Final = 0.1

TV: Final = "tv"
TV_MAX: Final = "tv_max"
# 0x61 (Tv) is asked this often while the highest flow temperature is kept.
TV_MAX_POLL_INTERVAL_MS: Final = 2000

type UartState = StateValue
# Progress of a survey: {"progress", "total"}, {"done", "survey"} or {"aborted"}.
type SurveyListener = Callable[[dict[str, Any]], None]


class SurveyError(Exception):
    """A survey cannot start; the code tells why."""

    def __init__(self, code: str) -> None:
        """Initialize with the reason."""
        super().__init__(code)
        self.code = code


@dataclass(frozen=True, slots=True, kw_only=True)
class Computed:
    """A value computed from table values."""

    key: str
    inputs: tuple[str, ...]
    raw: bool = False
    # Sides of the pressure sensor (outdoor unit profile) the value needs.
    sides: frozenset[PressureSide] | None = None

    def offered(self, unit: OutdoorUnit) -> bool:
        """Return True if the outdoor unit has what the value needs."""
        return self.sides is None or unit.pressure_side in self.sides


_HIGH: Final = frozenset({PressureSide.HIGH})
_ANY_SIDE: Final = frozenset(PressureSide)

# Computed entities and the table values they need. Subcooling and discharge
# superheat need the high pressure at the indoor heat exchanger while heating.
COMPUTED: Final[tuple[Computed, ...]] = (
    Computed(key=SUBCOOLING, inputs=(SATURATION, LIQUID), sides=_HIGH),
    Computed(key=SUPERHEAT, inputs=(SATURATION, DISCHARGE), sides=_HIGH),
    *(
        Computed(key=key, inputs=(PRESSURE, SATURATION), sides=_ANY_SIDE)
        for key in ROLE_KEYS
    ),
)


def resolve_protocol(
    option: str | None, detected: str | None, indoor: str | None = None
) -> tuple[Protocol | None, bool]:
    """Return the protocol to use and whether it may be detected again.

    A protocol forced in the options wins, then a detected one, then the
    protocol of the indoor unit; without any of them it is detected.
    """
    if option in (UartProtocol.I, UartProtocol.S):
        return Protocol(option), False
    if detected in (Protocol.I, Protocol.S):
        return Protocol(detected), True
    if indoor in (Protocol.I, Protocol.S):
        return Protocol(indoor), True
    return None, True


def uart_entities(
    unit: OutdoorUnit,
    protocol: Protocol | None,
    omitted: frozenset[str] = frozenset(),
) -> dict[str, bool]:
    """Return the key of every UART entity and whether it is enabled by default.

    Without a known protocol there are no entities; `omitted` are values the
    indoor unit does not report.
    """
    if protocol is None:
        return {}
    values = unit_values(unit, protocol)
    entities = {
        key: value.status is Status.CONFIRMED and value.value.enabled_default
        for key, value in values.items()
        if key not in omitted
    }
    for computed in COMPUTED:
        if computed.offered(unit) and all(key in values for key in computed.inputs):
            entities[computed.key] = not computed.raw and all(
                entities[key] for key in computed.inputs
            )
    return entities


def needed_values(values: dict[str, ActiveValue], active: Iterable[str]) -> set[str]:
    """Return the table keys to poll for the given active entity keys."""
    active = set(active)
    needed = {key for key in active if key in values}
    for computed in COMPUTED:
        if computed.key in active:
            needed.update(computed.inputs)
            if computed.key in (SUBCOOLING, SUPERHEAT):
                needed.update(CIRCUIT_INPUTS)
            if computed.key in ROLE_KEYS:
                needed.update(ROLE_INPUTS)
    return {key for key in needed if key in values}


def _log_value(active: ActiveValue, state: UartState) -> dict[str, Any]:
    """Return a decoded value for the debug log; unconfirmed values are marked."""
    value = active.value
    platform = "sensor" if value.platform is Platform.ENUM else value.platform.value
    name = entity_name_key(platform, value.translation_key or value.key)
    entry: dict[str, Any] = value_entry(
        value.key, name, format_state(state, value.unit, value.precision)
    )
    if active.status is Status.UNCONFIRMED:
        entry["unconfirmed"] = True
    return entry


def extra_registers(
    survey: dict[str, Any], protocol: Protocol, polled: Iterable[int]
) -> dict[int, int]:
    """Return register -> payload length of the valid answers of a survey not polled.

    Valid is an answer with a length; in protocol I also with the right
    checksum. In protocol S a wrong checksum is accepted as in normal polling.
    """
    polled = set(polled)
    extra: dict[int, int] = {}
    for key, entry in survey.get("registers", {}).items():
        register = int(key, 16)
        length = entry.get("length")
        if register in polled or entry.get("result") != "answer":
            continue
        if not isinstance(length, int):
            continue
        if protocol is Protocol.I and entry.get("checksum_ok") is not True:
            continue
        extra[register] = length
    return dict(sorted(extra.items()))


class UartCoordinator:
    """Poll the indoor unit over a bridge channel and keep the states."""

    def __init__(
        self,
        hass: HomeAssistant,
        channel: UartChannel,
        *,
        unit: OutdoorUnit,
        protocol: Protocol | None,
        may_detect: bool,
        active: Iterable[str],
        on_detected: Callable[[Protocol], None],
        log: BusLog | None = None,
        survey_storage: SurveyStorage | None = None,
        tv_max_publish_ms: int | None = None,
        omitted: frozenset[str] = frozenset(),
    ) -> None:
        """Initialize the coordinator.

        `protocol` None means the protocol is detected first; `on_detected`
        is called when a detection finds another protocol than `protocol`.
        `active` holds the keys of the enabled entities and the table keys
        the water side needs. With `tv_max_publish_ms` Tv is asked every 2 s
        and its highest value is kept for the water side, published at that
        interval.
        """
        self.hass = hass
        self._log = log
        self.survey_storage = survey_storage
        self.omitted = omitted
        self.water: WaterSide | None = None
        self.survey: RegisterSurvey | None = None
        self.survey_listener: SurveyListener | None = None
        self._lines: LineBuilder | None = None
        self._overflows: int | None = None
        self.channel = channel
        self.unit = unit
        self.protocol = protocol
        self.may_detect = may_detect
        self._on_detected = on_detected
        self.values = unit_values(unit, protocol) if protocol else {}
        active = set(active)
        needed = needed_values(self.values, active)
        self._polled = {
            key: value for key, value in self.values.items() if key in needed
        }
        self._by_register: dict[int, list[ActiveValue]] = defaultdict(list)
        for value in self._polled.values():
            self._by_register[value.layout.register].append(value)
        # Extra registers of a recording: their values are only logged.
        self._extra: dict[int, list[ActiveValue]] = {}
        self._detector = ProtocolDetector()
        # Answer read along while another instance polls and no protocol is known.
        self._listened = bytearray()
        self._detecting = False
        self._fallback = False
        self._halted = False
        self._last_detection: int | None = None
        self.detections: list[dict[str, Any]] = []
        self.parser = FrameParser(protocol or Protocol.I)
        self._tv_window: WindowMax | None = None
        self._tv_publish_ms = tv_max_publish_ms or 0
        if tv_max_publish_ms is not None and TV in self._polled:
            self._tv_window = WindowMax()
        self.scheduler = self._new_scheduler()
        self._circuit: RefrigerantCircuit | None = None
        if (
            active & {SUBCOOLING, SUPERHEAT}
            and SATURATION in self._polled
            and unit.pressure_side is PressureSide.HIGH
        ):
            self._circuit = RefrigerantCircuit(self._polled)
        self._roles: PressureRoles | None = None
        if (
            active & set(ROLE_KEYS)
            and PRESSURE in self._polled
            and unit.pressure_side is not None
        ):
            self._roles = PressureRoles(unit.pressure_side)
        self._states: dict[str, UartState] = {}
        self._raw: dict[str, str] = {}
        self._short_payload_logged: set[str] = set()
        self._listeners: dict[str, list[CALLBACK_TYPE]] = defaultdict(list)
        self._available = channel.available
        self._master = channel.node.master
        self._unsub_answer_poll: CALLBACK_TYPE | None = None

    def _new_scheduler(self) -> UartScheduler:
        if self.protocol is None:
            # Until a protocol is known, an I answer to 0x60 also counts.
            return UartScheduler(Protocol.I, [I_PROBE_REGISTER])
        scheduler = UartScheduler(
            self.protocol, (value.layout.register for value in self._polled.values())
        )
        if self._tv_window is not None:
            scheduler.set_interval(
                self._polled[TV].layout.register, TV_MAX_POLL_INTERVAL_MS
            )
        return scheduler

    @property
    def available(self) -> bool:
        """Return True while the bus can be used."""
        return self.channel.available

    def value_available(self, key: str) -> bool:
        """Return True unless the register of a table value does not answer."""
        value = self.values.get(key)
        return value is None or not self.scheduler.is_failed(value.layout.register)

    def state(self, key: str) -> UartState:
        """Return the current state of a value."""
        return self._states.get(key)

    @callback
    def async_start(self) -> CALLBACK_TYPE:
        """Follow the exchanges and the availability of the channel."""
        unsub_result = self.channel.async_add_listener(self._handle_result)
        unsub_node = self.channel.node.async_add_listener(self._handle_node)

        @callback
        def _stop() -> None:
            unsub_result()
            unsub_node()
            self._cancel_answer_poll()

        return _stop

    @callback
    def async_add_listener(self, key: str, listener: CALLBACK_TYPE) -> CALLBACK_TYPE:
        """Register a listener for changes of a value."""
        self._listeners[key].append(listener)

        @callback
        def _remove() -> None:
            self._listeners[key].remove(listener)

        return _remove

    @callback
    def _notify(self, keys: Iterable[str]) -> None:
        for key in keys:
            for listener in list(self._listeners.get(key, ())):
                listener()

    @property
    def master(self) -> bool:
        """Return True while this instance may send to the indoor unit."""
        return self.channel.node.master

    @callback
    def _handle_node(self) -> None:
        if self.survey is not None and not (self.master and self.channel.available):
            reason = "unavailable" if not self.channel.available else "not_master"
            self._end_survey({"aborted": reason})
        if self.master != self._master:
            self._master = self.master
            if not self._master:
                # The new master polls; its answers keep coming.
                self._cancel_answer_poll()
                self.scheduler.open = None
                self._detecting = False
        available = self.channel.available
        if available == self._available:
            return
        self._available = available
        if not available:
            self._reset()
        if self.water is not None:
            self.water.update()
        self._notify(list(self._listeners))

    def _reset(self) -> None:
        self._cancel_answer_poll()
        self.scheduler.reset()
        self.parser.clear()
        self._listened.clear()
        self._detecting = False
        self._states.clear()
        self._raw.clear()
        if self._tv_window is not None:
            self._tv_window.reset()
        if self._circuit is not None:
            self._circuit.reset()
        if self._roles is not None:
            self._roles.reset()

    # ------------------------------------------------------------ exchange

    def is_halted(self) -> bool:
        """Return True once a detected protocol change waits for the reload."""
        return self._halted

    @callback
    def _handle_result(self, result: UartExchangeResult) -> None:
        if self.is_halted():
            return
        clock = self.channel.clock
        now = clock.extend(result.now)
        self._lines = (
            self._log.builder(Bus.UART, now) if self._log is not None else None
        )
        try:
            self._handle_exchange(result, now)
        finally:
            if self._log is not None:
                self._log.async_emit(self._lines)
            self._lines = None

    def _handle_exchange(self, result: UartExchangeResult, now: int) -> None:
        clock = self.channel.clock
        master = self.master
        changed: set[str] = set()
        self._log_overflows(result.overflows)
        if self.survey is not None:
            self._survey_exchange(self.survey, result, now)
            return
        if result.sent_at is not None and master:
            sent_at = clock.extend(result.sent_at)
            if self._detecting:
                self._detector.sent(sent_at)
            else:
                self.scheduler.handle_sent(sent_at)
        if self._detecting:
            for piece in result.pieces:
                self._log_raw(clock.extend(piece.timestamp), piece.data)
            self._run_detection(now, b"".join(piece.data for piece in result.pieces))
        else:
            for piece in result.pieces:
                if piece.fresh:
                    self.parser.clear()
                if self.protocol is None and not master:
                    self._log_raw(clock.extend(piece.timestamp), piece.data)
                    self._listen(piece.fresh, piece.data)
                elif self.protocol is not None or master:
                    self._handle_bytes(
                        clock.extend(piece.timestamp), piece.data, changed
                    )
                if self.is_halted():
                    return
            if master:
                waiting = self.scheduler.open
                changed.update(self._register_keys(self.scheduler.check_timeout(now)))
                if (
                    waiting is not None
                    and self.scheduler.open is None
                    and self._lines is not None
                ):
                    self._lines.event("no_answer", register=f"{waiting.register:02X}")
        if self.is_halted():
            return
        if self._lines is not None:
            # the highest flow temperature belongs to the water side
            self._lines.computed(self._states, changed - {TV_MAX})
        if self.water is not None:
            self.water.update(self._lines)
        self._notify(changed)
        if not self.channel.available or not master:
            return
        if not self._detecting and self._should_detect(now):
            self._start_detection(now)
        elif not self._detecting and (request := self.scheduler.next_request(now)):
            self._send(request)
        if self._detecting or self.scheduler.open is not None:
            self._schedule_answer_poll()

    def _register_keys(self, register: int | None) -> set[str]:
        if register is None:
            return set()
        return {value.key for value in self._by_register.get(register, ())}

    @callback
    def _schedule_answer_poll(self) -> None:
        if self._unsub_answer_poll is not None:
            return

        @callback
        def _poll(_now: Any) -> None:
            self._unsub_answer_poll = None
            self.channel.async_request_exchange()

        self._unsub_answer_poll = async_call_later(
            self.hass,
            ANSWER_POLL_INTERVAL,
            HassJob(_poll, f"{DOMAIN} UART answer poll", cancel_on_shutdown=True),
        )

    @callback
    def _cancel_answer_poll(self) -> None:
        if self._unsub_answer_poll is not None:
            self._unsub_answer_poll()
            self._unsub_answer_poll = None

    def _send(self, data: bytes) -> None:
        if (lines := self._lines) is not None:
            lines.frame(TX, lines.now, data)
        self.channel.async_send(data)

    def _log_overflows(self, count: int) -> None:
        previous, self._overflows = self._overflows, count
        if self._lines is not None and previous is not None and count > previous:
            self._lines.event("overflow", count=count - previous)

    def _log_raw(self, timestamp: int, data: bytes) -> None:
        if self._lines is not None and data:
            self._lines.frame(RX, timestamp, data, event={"kind": "detection"})

    def _handle_bytes(self, timestamp: int, data: bytes, changed: set[str]) -> None:
        if not data:
            return
        for event in self.parser.feed(data):
            match event.kind:
                case EventKind.NAK:
                    if self._lines is not None:
                        details = (
                            {"register": f"{self.scheduler.open.register:02X}"}
                            if self.scheduler.open is not None
                            else {}
                        )
                        self._lines.frame(
                            RX, timestamp, event.data, event={"kind": "nak", **details}
                        )
                    changed.update(self._register_keys(self.scheduler.handle_failure()))
                case EventKind.INVALID:
                    if self._lines is not None:
                        self._lines.frame(
                            RX, timestamp, event.data, event={"kind": "dropped"}
                        )
                    _LOGGER.debug("Dropped UART bytes %s", event.data.hex(" ").upper())
                case EventKind.FRAME:
                    assert event.frame is not None
                    self._handle_frame(timestamp, event.frame, changed)
                    if self.is_halted():
                        return

    def _handle_frame(self, timestamp: int, frame: Frame, changed: set[str]) -> None:
        if not frame.checksum_ok:
            _LOGGER.debug(
                "UART frame with wrong checksum used: %s", frame.raw.hex(" ").upper()
            )
        if self.scheduler.handle_frame(timestamp, frame):
            changed.update(self._register_keys(frame.register))
        if self.protocol is None:
            _LOGGER.info("UART protocol I confirmed by an answer")
            self._detected(Protocol.I)
            return
        if frame.register in self._extra:
            self._handle_extra(timestamp, frame)
            return
        decoded: set[str] = set()
        values: list[dict[str, Any]] = []
        short: list[str] = []
        for active in self._by_register.get(frame.register, ()):
            if not active.layout.fits(frame.payload):
                short.append(active.key)
                if active.key not in self._short_payload_logged:
                    self._short_payload_logged.add(active.key)
                    _LOGGER.warning(
                        "UART register 0x%02X has %d payload bytes; %s is not in it",
                        frame.register,
                        len(frame.payload),
                        active.key,
                    )
                continue
            self._raw[active.key] = frame.raw.hex().upper()
            state = decode(active.value, active.layout, frame.payload, self.unit)
            if (
                active.key == TV
                and self._tv_window is not None
                and isinstance(state, float)
            ):
                maximum = self._tv_window.add(state, timestamp, self._tv_publish_ms)
                if maximum is not None:
                    self._set(TV_MAX, maximum, changed)
            if self._lines is not None:
                values.append(_log_value(active, state))
            self._set(active.key, state, changed)
            decoded.add(active.key)
        if self._lines is not None:
            self._log_frame(self._lines, timestamp, frame, values, short)
        self._update_circuit(decoded, changed)
        if self._roles is not None and decoded:
            for key, value in self._roles.update(self._states).as_states().items():
                self._set(key, value, changed)

    def _handle_extra(self, timestamp: int, frame: Frame) -> None:
        """Log an answer of an extra register; no entity changes."""
        if (lines := self._lines) is None:
            return
        values: list[dict[str, Any]] = []
        short: list[str] = []
        for active in self._extra[frame.register]:
            if not active.layout.fits(frame.payload):
                short.append(active.key)
                continue
            state = decode(active.value, active.layout, frame.payload, self.unit)
            values.append(_log_value(active, state))
        self._log_frame(lines, timestamp, frame, values, short)

    @callback
    def async_set_extra(self, registers: dict[int, int]) -> None:
        """Ask further registers once a minute; register -> payload length.

        Their answers are logged with the values the table knows for the
        unit, but change no entity.
        """
        self.async_clear_extra()
        if self.protocol is None:
            return
        extra = {
            register: length
            for register, length in registers.items()
            if register not in self._by_register
        }
        self._extra = {
            register: [
                value
                for value in self.values.values()
                if value.layout.register == register
            ]
            for register in extra
        }
        if self.protocol is Protocol.S:
            self.parser.s_lengths = {
                register: length + 2 for register, length in extra.items()
            }
        self.scheduler.set_extra(extra)
        self.channel.async_request_exchange()

    @callback
    def async_clear_extra(self) -> None:
        """Stop asking the extra registers."""
        self._extra = {}
        self.parser.s_lengths = {}
        self.scheduler.clear_extra()

    @property
    def extra(self) -> list[int]:
        """Return the extra registers being asked."""
        return sorted(self._extra)

    @property
    def polled_registers(self) -> set[int]:
        """Return the registers the entities need."""
        return set(self._by_register)

    @staticmethod
    def _log_frame(
        lines: LineBuilder,
        timestamp: int,
        frame: Frame,
        values: list[dict[str, Any]],
        short: list[str],
    ) -> None:
        event: dict[str, Any] | None = None
        if not frame.checksum_ok:
            event = {"kind": "checksum"}
        elif short:
            event = {"kind": "short_payload", "key": ", ".join(short)}
        elif not values:
            event = {"kind": "unknown", "register": f"{frame.register:02X}"}
        lines.frame(RX, timestamp, frame.raw, values=values, event=event)

    def _set(self, key: str, state: UartState, changed: set[str]) -> None:
        if key in self._states and self._states[key] == state:
            return
        self._states[key] = state
        changed.add(key)

    def _update_circuit(self, decoded: set[str], changed: set[str]) -> None:
        circuit = self._circuit
        if circuit is None:
            return
        result: CircuitValues | None = None
        if decoded & CIRCUIT_TRIGGERS:
            result = circuit.update_circuit(self._states)
        elif decoded & STATE_TRIGGERS:
            result = circuit.update_state(self._states)
        if result is not None:
            self._set(SUBCOOLING, result.subcooling, changed)
            self._set(SUPERHEAT, result.superheat, changed)

    # -------------------------------------------------------------- survey

    @callback
    def async_start_survey(self, listener: SurveyListener) -> None:
        """Ask every register once; the normal polling waits meanwhile."""
        if self.survey is not None:
            raise SurveyError("busy")
        if not self.channel.available:
            raise SurveyError("unavailable")
        if not self.master:
            raise SurveyError("not_master")
        if self.protocol is None or self._detecting or self._halted:
            raise SurveyError("no_protocol")
        self.scheduler.open = None
        self.parser.clear()
        self.survey = RegisterSurvey(self.protocol)
        self.survey_listener = listener
        self.channel.async_request_exchange()

    @callback
    def async_cancel_survey(self) -> None:
        """Stop a running survey; the normal polling goes on."""
        if self.survey is not None:
            self._end_survey({"aborted": "cancelled"})

    def _end_survey(self, message: dict[str, Any]) -> None:
        listener = self.survey_listener
        self.survey = None
        self.survey_listener = None
        if listener is not None:
            listener(message)

    def _survey_exchange(
        self, survey: RegisterSurvey, result: UartExchangeResult, now: int
    ) -> None:
        clock = self.channel.clock
        if result.sent_at is not None:
            survey.sent(clock.extend(result.sent_at))
        for piece in result.pieces:
            survey.feed(clock.extend(piece.timestamp), piece.data)
        if (entry := survey.check(now)) is not None:
            self._log_survey(entry)
            if self.survey_listener is not None:
                self.survey_listener(
                    {"progress": len(survey.entries), "total": survey.total}
                )
        if survey.done:
            self._finish_survey(survey)
            return
        if (request := survey.next_request(now)) is not None:
            self._send(request)
        self._schedule_answer_poll()

    def _log_survey(self, entry: SurveyEntry) -> None:
        if (lines := self._lines) is None:
            return
        register = f"{entry.register:02X}"
        kind = f"survey_{entry.result}"
        if entry.data:
            lines.frame(
                RX, lines.now, entry.data, event={"kind": kind, "register": register}
            )
        else:
            lines.event(kind, register=register)

    def _finish_survey(self, survey: RegisterSurvey) -> None:
        assert self.protocol is not None
        stored = {
            "at": dt_util.utcnow().isoformat(),
            "protocol": self.protocol.value,
            "registers": survey.result(),
        }
        if self.survey_storage is not None:
            self.hass.async_create_task(
                self.survey_storage.async_save(stored), f"{DOMAIN} store survey"
            )
        self._end_survey({"done": True, "survey": stored})

    # ----------------------------------------------------------- detection

    def _listen(self, fresh: bool, data: bytes) -> None:
        """Recognise the protocol in the answers to the requests of the master."""
        if not self.may_detect:
            return
        if fresh:
            self._listened.clear()
        self._listened.extend(data)
        if (protocol := recognise(bytes(self._listened))) is not None:
            self._detected(protocol)

    def _should_detect(self, now: int) -> bool:
        if not self.may_detect:
            return False
        if self.protocol is None and self._last_detection is None:
            return True
        if not self.scheduler.all_failed:
            return False
        return (
            self._last_detection is None
            or now - self._last_detection >= FAILED_INTERVAL_MS
        )

    def _start_detection(self, now: int) -> None:
        self._detecting = True
        self._last_detection = now
        self.scheduler.open = None
        self.parser.clear()
        self._send(self._detector.start(now))

    def _run_detection(self, now: int, data: bytes) -> None:
        detection = self._detector.feed(data) if data else None
        if detection is None:
            probe, detection = self._detector.check_timeout(now)
            if probe is not None:
                self._send(probe)
        if detection is not None:
            self._detection_done(now, detection)

    def _detection_done(self, now: int, detection: Detection) -> None:
        self._detecting = False
        self.detections.append({"at": now, "protocol": detection.protocol})
        del self.detections[:-5]
        if detection.protocol is None:
            if self.protocol is None:
                _LOGGER.info("No answer to the UART protocol detection; trying I")
            else:
                _LOGGER.debug("No answer to the UART protocol detection")
            return
        if detection.protocol is self.protocol:
            _LOGGER.debug("UART protocol %s detected again", detection.protocol)
            self.scheduler.retry_failed()
            return
        self._detected(detection.protocol)

    def _detected(self, protocol: Protocol) -> None:
        if self.protocol is None:
            _LOGGER.info("UART protocol %s detected", protocol.upper())
        else:
            _LOGGER.warning(
                "The indoor unit no longer answers in UART protocol %s but in %s",
                self.protocol.upper(),
                protocol.upper(),
            )
        self._halted = True
        self._cancel_answer_poll()
        self._on_detected(protocol)

    # ---------------------------------------------------------- diagnostics

    def diagnostics(self) -> dict[str, Any]:
        """Return the values, the protocol and the polling state."""
        return {
            "available": self.available,
            "outdoor_unit": self.unit.model,
            "protocol": self.protocol,
            "master": self.master,
            "may_detect": self.may_detect,
            "detecting": self._detecting,
            "detections": list(self.detections),
            "values": {
                key: {"state": state, "frame": self._raw.get(key)}
                for key, state in sorted(self._states.items())
            },
            "polled": sorted(self._polled),
            "pending_bytes": self.parser.pending.hex().upper(),
            "scheduler": self.scheduler.diagnostics(),
            "survey_running": self.survey is not None,
            "survey": self.survey_storage.survey if self.survey_storage else None,
        }
