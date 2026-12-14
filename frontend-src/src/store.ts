// The data store of the debugger in the integration and the time span the
// views show of it.

/** Kind of a logged value. */
export type ValueKind = "number" | "binary" | "text";

/** A value of the data store of the debugger. */
export interface StoreValue {
  /** `<bus>.<key>` */
  id: string;
  bus: string;
  key: string;
  /** Translation key of the entity name, empty without an entity. */
  name: string;
  kind: ValueKind;
  unit: string | null;
  /** Group in the value list of the charts tab. */
  group?: ValueGroup;
}

/** A value the device offers without data in the store (greyed in the lists). */
export interface SupportedValue {
  id: string;
  bus: string;
  key: string;
  /** Translation key of the entity name. */
  name: string;
  group?: ValueGroup;
  /** Its entity is disabled (live data only). */
  disabled?: boolean;
}

/** Groups of the value list, in their order; the first is always open. */
export const VALUE_GROUPS = [
  "dashboard",
  "measurement",
  "setting",
  "equipment",
  "integration",
] as const;
export type ValueGroup = (typeof VALUE_GROUPS)[number];

/** Group of a value; unknown groups count as measurements. */
export function valueGroup(value: { group?: ValueGroup | string }): ValueGroup {
  return VALUE_GROUPS.includes(value.group as ValueGroup)
    ? (value.group as ValueGroup)
    : "measurement";
}

/** State of the data store (WebSocket `debug/store/subscribe`). */
export interface StoreState {
  /** `live`, `recording` or `import` */
  source: string;
  /** Id of the loaded recording or file name of the imported log. */
  name?: string | null;
  /** Whether live lines are taken. */
  recording?: boolean;
  /** A recording runs: the live lines cannot be stopped. */
  recording_locked?: boolean;
  /** Times of the oldest and the newest line. */
  first: number | null;
  last: number | null;
  lines: number;
  /** Buses with lines in the store. */
  buses?: string[];
  /** Head of the store: this device or the one of the loaded file. */
  device?: unknown;
  values: StoreValue[];
  /** Values the device offers that have no data in the store. */
  supported?: SupportedValue[];
}

const MINUTE = 60 * 1000;

/** Lengths of the time span to choose (ms); undefined: the whole store. */
export const SPANS: (number | undefined)[] = [
  undefined,
  5 * MINUTE,
  15 * MINUTE,
  30 * MINUTE,
  60 * MINUTE,
  120 * MINUTE,
  300 * MINUTE,
  720 * MINUTE,
  1440 * MINUTE,
];

/** Length of the time span when the page opens. */
export const DEFAULT_SPAN = 15 * MINUTE;

/** Short text of a span: "5 min", "2 h". */
export function spanText(span: number): string {
  return span < 60 * MINUTE
    ? `${span / MINUTE} min`
    : `${span / (60 * MINUTE)} h`;
}

/** Start time of a recording from its id, e.g. `20261201T171915Z`. */
export function recordingTime(id: string): Date | undefined {
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(id);
  if (!match) return undefined;
  const [y = 0, mo = 1, d = 1, h = 0, mi = 0, s = 0] = match
    .slice(1)
    .map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, mi, s));
}

/** The time span the views show. */
export interface TimeRange {
  start: number;
  end: number;
  /** The end follows the newest line of the store. */
  following: boolean;
}

/**
 * The time span of a view: `span` ms (undefined: the whole store) ending at
 * `end` (undefined: the newest line, following the store).
 */
export function viewRange(
  state: StoreState | undefined,
  span: number | undefined,
  end: number | undefined,
  now = Date.now(),
): TimeRange {
  const last = state?.last ?? now;
  const first = state?.first ?? last;
  const until = end === undefined ? last : Math.min(end, last);
  const start = span === undefined ? first : Math.max(first, until - span);
  return { start, end: until, following: end === undefined };
}

/** Date and time to the second, e.g. "05.12., 14:10:00". */
export function formatMoment(at: number, language: string): string {
  return new Date(at).toLocaleString(language, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
