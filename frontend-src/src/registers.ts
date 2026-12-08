// Tab "Registers" of the debugger: the registers of the logged frames, how
// their bytes changed, and a decoding of chosen bytes as a chart, next to known
// values of the data store. Only the frames of the store are used.

import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";

import {
  REFRESH_MS,
  buildHistory,
  historyStates,
  loadHaCharts,
  type HistoryData,
  type Point,
  type SeriesAnswer,
  type ValueTexts,
} from "./charts";
import { bundleLanguage, localize } from "./localize";
import type { StoreState, StoreValue, TimeRange } from "./store";
import type { HassEntity, HomeAssistant } from "./types";
import { PICKER_STYLES } from "./value-picker";
import { DOMAIN } from "./view";

/** How one byte of a register changed in the time span. */
export interface RegisterByte {
  index: number;
  distinct: number;
  min: number;
  max: number;
  changes: number;
  /** The table of the integration decodes it already. */
  known: boolean;
}

/** A register of the logged frames (`debug/registers`). */
export interface RegisterInfo {
  id: string;
  bus: string;
  /** CAN ID of the sender; null for UART. */
  source: string | null;
  register: string;
  changes: number;
  length: number;
  bytes: RegisterByte[];
}

interface RegistersAnswer {
  start: number;
  end: number;
  registers: RegisterInfo[];
}

interface RawAnswer {
  points: [number, string][];
}

export const FORMATS = [
  "u8",
  "s8",
  "u16be",
  "s16be",
  "u16le",
  "s16le",
] as const;
export type Format = (typeof FORMATS)[number];
export const DIVISORS = [1, 10, 100, 256] as const;
export type Display = "auto" | "line" | "timeline";

/** How to read a value from the payload of a register. */
export interface Decoding {
  offset: number;
  format: Format;
  divisor: number;
  /** Bit mask in hex; empty for the whole value. The value is shifted right. */
  mask: string;
  display: Display;
}

export const DEFAULT_DECODING: Decoding = {
  offset: 0,
  format: "u8",
  divisor: 1,
  mask: "",
  display: "auto",
};

/** Up to this many distinct values a value is drawn as a time line. */
export const TIMELINE_VALUES = 8;

/** Return the value of a payload (bytes in hex), null if it is too short. */
export function decode(hex: string, decoding: Decoding): number | null {
  const bytes = hex
    .split(" ")
    .filter(Boolean)
    .map((byte) => parseInt(byte, 16));
  const wide =
    decoding.format.startsWith("u16") || decoding.format.startsWith("s16");
  const size = wide ? 2 : 1;
  if (decoding.offset < 0 || decoding.offset + size > bytes.length) return null;
  const first = bytes[decoding.offset] ?? 0;
  const second = bytes[decoding.offset + 1] ?? 0;
  let raw = !wide
    ? first
    : decoding.format.endsWith("le")
      ? first | (second << 8)
      : (first << 8) | second;
  const mask = decoding.mask.trim() ? parseInt(decoding.mask.trim(), 16) : NaN;
  if (Number.isFinite(mask) && mask > 0) {
    raw &= mask;
    let shift = mask;
    while (shift && !(shift & 1)) {
      raw >>= 1;
      shift >>= 1;
    }
  } else if (decoding.format.startsWith("s")) {
    const bits = size * 8;
    if (raw & (1 << (bits - 1))) raw -= 1 << bits;
  }
  return raw / decoding.divisor;
}

/** Return the decoded changes of the payloads; repeated values are left out. */
export function decodedPoints(
  points: [number, string][],
  decoding: Decoding,
): Point[] {
  const result: Point[] = [];
  for (const [time, hex] of points) {
    const value = decode(hex, decoding);
    const last = result.at(-1);
    if (last && last[1] === value) continue;
    result.push([time, value]);
  }
  return result;
}

/** Whether decoded values are drawn as a time line. */
export function asTimeline(points: Point[], display: Display): boolean {
  if (display !== "auto") return display === "timeline";
  const values = new Set(
    points.map(([, value]) => value).filter((value) => value !== null),
  );
  return values.size <= TIMELINE_VALUES;
}

/** Text of a register: `UART 20`, `CAN 180 FA 06 9C`. */
export function registerText(info: {
  bus: string;
  source: string | null;
  register: string;
}): string {
  return [info.bus.toUpperCase(), info.source, info.register]
    .filter(Boolean)
    .join(" ");
}

/** Key of the settings of the tab in the local storage of the browser. */
export const REGISTERS_KEY = "daikin_heat_pump_control.registers";

/** What the tab keeps per browser: filters, chosen register, decodings, values to compare. */
export interface RegistersSettings {
  unknownOnly: boolean;
  changingOnly: boolean;
  filter: string;
  selected?: string;
  /** The last decoding of each register. */
  decodings: Record<string, Decoding>;
  compare: string[];
}

/** Return a stored decoding, or undefined when it is not a valid one. */
function validDecoding(value: unknown): Decoding | undefined {
  const item = value as Partial<Decoding> | null;
  if (
    !item ||
    typeof item.offset !== "number" ||
    !FORMATS.includes(item.format as Format) ||
    !(DIVISORS as readonly number[]).includes(item.divisor as number) ||
    typeof item.mask !== "string" ||
    !["auto", "line", "timeline"].includes(item.display as string)
  )
    return undefined;
  return {
    offset: item.offset,
    format: item.format as Format,
    divisor: item.divisor as number,
    mask: item.mask,
    display: item.display as Display,
  };
}

/** Return the stored settings; missing or broken entries get the default. */
export function loadRegisterSettings(
  storage: Storage = localStorage,
): RegistersSettings {
  let stored: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(storage.getItem(REGISTERS_KEY) ?? "{}");
    if (parsed && typeof parsed === "object")
      stored = parsed as Record<string, unknown>;
  } catch {
    // Unreadable: the defaults apply.
  }
  const decodings: Record<string, Decoding> = {};
  if (stored.decodings && typeof stored.decodings === "object")
    for (const [id, value] of Object.entries(stored.decodings)) {
      const decoding = validDecoding(value);
      if (decoding) decodings[id] = decoding;
    }
  return {
    unknownOnly:
      typeof stored.unknownOnly === "boolean" ? stored.unknownOnly : true,
    changingOnly:
      typeof stored.changingOnly === "boolean" ? stored.changingOnly : true,
    filter: typeof stored.filter === "string" ? stored.filter : "",
    selected: typeof stored.selected === "string" ? stored.selected : undefined,
    decodings,
    compare: Array.isArray(stored.compare)
      ? stored.compare.filter((id): id is string => typeof id === "string")
      : [],
  };
}

function saveRegisterSettings(settings: RegistersSettings): void {
  try {
    localStorage.setItem(REGISTERS_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or blocked.
  }
}

/** A context-request event of the Lit context protocol. */
interface ContextRequest extends Event {
  context?: unknown;
  subscribe?: boolean;
  callback?: (value: unknown, unsubscribe?: () => void) => void;
}

export class DaikinDebuggerRegisters extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) store?: StoreState;
  @property({ attribute: false }) range?: TimeRange;

  @state() private registers?: RegisterInfo[];
  @state() private error?: string;
  private readonly settings = loadRegisterSettings();
  @state() private unknownOnly = this.settings.unknownOnly;
  @state() private changingOnly = this.settings.changingOnly;
  @state() private filter = this.settings.filter;
  @state() private selected = this.settings.selected;
  @state() private decoding: Decoding = (this.selected &&
    this.settings.decodings[this.selected]) || {
    ...DEFAULT_DECODING,
  };
  @state() private raw?: [number, string][];
  @state() private compare: string[] = this.settings.compare;
  @state() private compareAnswer?: SeriesAnswer;
  @state() private missing?: string[];
  @state() private history?: HistoryData;

  private asked?: string;
  private askedAt = 0;
  private request = 0;
  private readonly stateSubscribers = new Set<(value: unknown) => void>();

  private get language(): string {
    return bundleLanguage(this.hass?.locale?.language ?? this.hass?.language);
  }

  private t(key: string): string {
    return localize(this.language, `registers.${key}`);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.missing === undefined)
      void loadHaCharts().then((missing) => {
        this.missing = missing;
      });
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has("hass"))
      this.toggleAttribute("dark", this.hass?.themes?.darkMode ?? false);
  }

  protected override updated(changed: PropertyValues): void {
    // the options of a select exist only after its own bindings: set the
    // chosen one afterwards (also after the user changed the select)
    for (const select of this.shadowRoot?.querySelectorAll<HTMLSelectElement>(
      "select[data-value]",
    ) ?? [])
      select.value = select.dataset.value ?? "";
    if (
      changed.has("decoding") ||
      changed.has("raw") ||
      changed.has("compareAnswer")
    )
      this.rebuild();
    if (
      [
        "unknownOnly",
        "changingOnly",
        "filter",
        "selected",
        "decoding",
        "compare",
      ].some((key) => changed.has(key))
    )
      this.save();
    this.refreshIfNeeded();
  }

  /** What to ask for the time span: the newest part, the whole or a fixed one. */
  private spanRequest(): Record<string, number> {
    const range = this.range;
    if (!range) return {};
    if (!range.following) return { start: range.start, end: range.end };
    const whole =
      this.store?.first !== null &&
      this.store?.first !== undefined &&
      range.start <= this.store.first;
    return whole ? {} : { span: range.end - range.start };
  }

  /** Ask again when the time span or the choice changed, and every 10 s while it follows. */
  private refreshIfNeeded(): void {
    if (!this.hass || !this.store || !this.range) return;
    const asked = JSON.stringify([
      this.spanRequest(),
      this.selected,
      this.compare,
    ]);
    const due = this.range.following && Date.now() - this.askedAt >= REFRESH_MS;
    if (asked === this.asked && !due) return;
    this.asked = asked;
    this.askedAt = Date.now();
    void this.refresh();
  }

  private async refresh(): Promise<void> {
    const hass = this.hass;
    if (!hass) return;
    const request = ++this.request;
    const span = this.spanRequest();
    try {
      const overview = await hass.callWS<RegistersAnswer>({
        type: `${DOMAIN}/debug/registers`,
        ...span,
      });
      const raw = this.selected
        ? await hass.callWS<RawAnswer>({
            type: `${DOMAIN}/debug/register/raw`,
            register: this.selected,
            ...span,
          })
        : undefined;
      const compare = this.compare.length
        ? await hass.callWS<SeriesAnswer>({
            type: `${DOMAIN}/debug/series/get`,
            ids: this.compare,
            ...span,
            points: Math.max(200, Math.min(2000, Math.round(this.clientWidth))),
          })
        : undefined;
      if (request !== this.request) return;
      this.registers = overview.registers;
      this.raw = raw?.points;
      this.compareAnswer = compare;
      this.error = undefined;
    } catch (err) {
      if (request === this.request)
        this.error = (err as { code?: string })?.code ?? "error";
    }
  }

  private get selectedInfo(): RegisterInfo | undefined {
    return this.registers?.find((info) => info.id === this.selected);
  }

  private get compareValues(): StoreValue[] {
    return (this.store?.values ?? []).filter((value) =>
      this.compare.includes(value.id),
    );
  }

  private valueLabel(value: {
    name: string;
    key: string;
    bus: string;
  }): string {
    const name = (value.name && this.hass?.localize?.(value.name)) || value.key;
    return `${name} (${value.bus.toUpperCase()})`;
  }

  /** The decoded register as a value of the charts, with its points. */
  private decodedValue(): { value: StoreValue; points: Point[] } | undefined {
    const info = this.selectedInfo;
    if (!info || !this.raw) return undefined;
    const points = decodedPoints(this.raw, this.decoding);
    const timeline = asTimeline(points, this.decoding.display);
    const { offset, format, divisor, mask } = this.decoding;
    const key = [
      registerText(info),
      `${this.t("byte")} ${offset}`,
      format,
      divisor !== 1 ? `/${divisor}` : "",
      mask.trim() ? `& ${mask.trim()}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    return {
      value: {
        id: `register.${info.id}`,
        bus: "register",
        key,
        name: "",
        kind: timeline ? "text" : "number",
        unit: null,
      },
      points: timeline
        ? points.map(([time, value]) => [
            time,
            value === null ? null : String(value),
          ])
        : points,
    };
  }

  private rebuild(): void {
    const decoded = this.decodedValue();
    const values: StoreValue[] = [];
    const series: Record<string, Point[]> = {
      ...(this.compareAnswer?.series ?? {}),
    };
    if (decoded) {
      values.push(decoded.value);
      series[decoded.value.id] = decoded.points;
    }
    values.push(...this.compareValues);
    const texts: ValueTexts = {
      label: (value) =>
        value.bus === "register" ? value.key : this.valueLabel(value),
      state: (value, state) => {
        if (value.kind === "binary")
          return (
            this.hass?.localize?.(
              `component.binary_sensor.entity_component._.state.${state}`,
            ) || state
          );
        const key = value.name.endsWith(".name")
          ? `${value.name.slice(0, -".name".length)}.state.${state}`
          : "";
        return (key && this.hass?.localize?.(key)) || state;
      },
      unknown: this.hass?.localize?.("state.default.unknown") || "?",
    };
    this.history = values.length
      ? buildHistory(values, series, texts)
      : undefined;
    const states = this.chartStates;
    for (const subscriber of this.stateSubscribers) subscriber(states);
  }

  private get chartStates(): Record<string, HassEntity | undefined> {
    return {
      ...(this.hass?.states ?? {}),
      ...(this.history ? historyStates(this.history) : {}),
    };
  }

  /** Answer the charts' requests for the states with the decoded values. */
  private onContextRequest(event: Event): void {
    const request = event as ContextRequest;
    if (request.context !== "states" || !request.callback) return;
    event.stopPropagation();
    const callback = request.callback;
    if (request.subscribe) {
      this.stateSubscribers.add(callback);
      callback(this.chartStates, () => this.stateSubscribers.delete(callback));
    } else {
      callback(this.chartStates);
    }
  }

  /** Keep the settings of the tab, with the decoding of the chosen register. */
  private save(): void {
    const decodings = { ...this.settings.decodings };
    if (this.selected) decodings[this.selected] = this.decoding;
    this.settings.decodings = decodings;
    saveRegisterSettings({
      unknownOnly: this.unknownOnly,
      changingOnly: this.changingOnly,
      filter: this.filter,
      selected: this.selected,
      decodings,
      compare: this.compare,
    });
  }

  private select(id: string, offset?: number): void {
    if (id !== this.selected) {
      this.selected = id;
      this.raw = undefined;
      // the last decoding of the register; CAN carries words: 16 bit big-endian
      const stored = this.settings.decodings[id];
      this.decoding = stored
        ? { ...stored, offset: offset ?? stored.offset }
        : {
            ...DEFAULT_DECODING,
            format: id.startsWith("can.") ? "u16be" : "u8",
            offset: offset ?? 0,
          };
    } else if (offset !== undefined) {
      this.decoding = { ...this.decoding, offset };
    }
  }

  private setDecoding(change: Partial<Decoding>): void {
    this.decoding = { ...this.decoding, ...change };
  }

  override render() {
    if (this.error) return html`<p class="note">${this.t("error")}</p>`;
    if (!this.registers) return html`<p class="note">${this.t("loading")}</p>`;
    return html`${this.renderFilters()} ${this.renderTable()}
    ${this.renderDetail()}`;
  }

  private renderFilters() {
    return html`<div class="row filters">
      <label>
        <input
          type="checkbox"
          class="unknown-only"
          .checked=${this.unknownOnly}
          @change=${(event: Event) => {
            this.unknownOnly = (event.target as HTMLInputElement).checked;
          }}
        />
        ${this.t("unknown_only")}
      </label>
      <label>
        <input
          type="checkbox"
          class="changing-only"
          .checked=${this.changingOnly}
          @change=${(event: Event) => {
            this.changingOnly = (event.target as HTMLInputElement).checked;
          }}
        />
        ${this.t("changing_only")}
      </label>
      <input
        class="filter"
        type="search"
        .value=${this.filter}
        placeholder=${this.t("filter")}
        @input=${(event: Event) => {
          this.filter = (event.target as HTMLInputElement).value;
        }}
      />
    </div>`;
  }

  /** Bytes a row shows: by the filters. */
  private shownBytes(info: RegisterInfo): RegisterByte[] {
    return info.bytes.filter(
      (byte) =>
        (!this.unknownOnly || !byte.known) &&
        (!this.changingOnly || byte.changes > 0),
    );
  }

  private renderTable() {
    const filter = this.filter.trim().toLowerCase();
    const rows = (this.registers ?? []).filter((info) => {
      if (filter && !registerText(info).toLowerCase().includes(filter))
        return false;
      return this.shownBytes(info).length > 0;
    });
    if (rows.length === 0) return html`<p class="note">${this.t("none")}</p>`;
    return html`<table class="registers">
      <thead>
        <tr>
          <th>${this.t("register")}</th>
          <th>${this.t("changes")}</th>
          <th>${this.t("bytes")}</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(
          (info) =>
            html`<tr
              class="register ${info.id === this.selected ? "on" : ""}"
              @click=${() => this.select(info.id)}
            >
              <td>${registerText(info)}</td>
              <td class="number">${info.changes}</td>
              <td>
                ${this.shownBytes(info).map(
                  (byte) =>
                    html`<button
                      type="button"
                      class="byte ${byte.known ? "known" : "unknown"}"
                      @click=${(event: Event) => {
                        event.stopPropagation();
                        this.select(info.id, byte.index);
                      }}
                    >
                      ${byte.index}
                    </button>`,
                )}
              </td>
            </tr>`,
        )}
      </tbody>
    </table>`;
  }

  private renderDetail() {
    const info = this.selectedInfo;
    if (!info) return html`<p class="note">${this.t("choose")}</p>`;
    return html`<div class="detail">
      <h3>${registerText(info)}</h3>
      <table class="bytes">
        <thead>
          <tr>
            <th>${this.t("byte")}</th>
            <th>${this.t("distinct")}</th>
            <th>${this.t("min")}</th>
            <th>${this.t("max")}</th>
            <th>${this.t("changes")}</th>
            <th>${this.t("known")}</th>
          </tr>
        </thead>
        <tbody>
          ${info.bytes.map(
            (byte) =>
              html`<tr
                class="${byte.index === this.decoding.offset ? "on" : ""}"
                @click=${() => this.setDecoding({ offset: byte.index })}
              >
                <td class="number">${byte.index}</td>
                <td class="number">${byte.distinct}</td>
                <td class="number">${byte.min}</td>
                <td class="number">${byte.max}</td>
                <td class="number">${byte.changes}</td>
                <td>${byte.known ? this.t("yes") : ""}</td>
              </tr>`,
          )}
        </tbody>
      </table>
      ${this.renderDecoding(info)} ${this.renderCompare()} ${this.renderChart()}
    </div>`;
  }

  private renderDecoding(info: RegisterInfo) {
    const select = <T extends string | number>(
      name: string,
      options: readonly T[],
      current: T,
      text: (option: T) => string,
      change: (value: string) => void,
    ) =>
      html`<label>
        ${this.t(name)}
        <select
          class=${name}
          data-value=${String(current)}
          @change=${(event: Event) => change((event.target as HTMLSelectElement).value)}
        >
          ${options.map(
            (option) =>
              html`<option
                value=${String(option)}
                ?selected=${option === current}
              >
                ${text(option)}
              </option>`,
          )}
        </select>
      </label>`;
    const offsets = Array.from({ length: info.length }, (_, index) => index);
    return html`<div class="row decoding">
      ${select("byte", offsets, this.decoding.offset, String, (value) =>
        this.setDecoding({ offset: Number(value) }),
      )}
      ${select(
        "format",
        FORMATS,
        this.decoding.format,
        (option) => this.t(`format_${option}`),
        (value) => this.setDecoding({ format: value as Format }),
      )}
      ${select(
        "divisor",
        DIVISORS,
        this.decoding.divisor as (typeof DIVISORS)[number],
        String,
        (value) => this.setDecoding({ divisor: Number(value) }),
      )}
      <label>
        ${this.t("mask")}
        <input
          class="mask"
          type="text"
          size="6"
          .value=${this.decoding.mask}
          placeholder="FF"
          @change=${(event: Event) => this.setDecoding({ mask: (event.target as HTMLInputElement).value })}
        />
      </label>
      ${select(
        "display",
        ["auto", "line", "timeline"] as const,
        this.decoding.display,
        (option) => this.t(`display_${option}`),
        (value) => this.setDecoding({ display: value as Display }),
      )}
    </div>`;
  }

  private renderCompare() {
    return html`<div class="compare">
      <span>${this.t("compare")}</span>
      <daikin-value-picker
        .hass=${this.hass}
        .store=${this.store}
        .selected=${this.compare}
        @selected-changed=${(event: CustomEvent<{ selected: string[] }>) => {
          this.compare = event.detail.selected;
        }}
      ></daikin-value-picker>
    </div>`;
  }

  private renderChart() {
    if (this.missing === undefined)
      return html`<p class="note">${this.t("loading")}</p>`;
    if (this.missing.length > 0)
      return html`<p class="note">${this.t("unavailable")}</p>`;
    if (!this.history || !this.raw) return nothing;
    return html`<div
      class="charts"
      @context-request=${(event: Event) => this.onContextRequest(event)}
    >
      <state-history-charts
        .hass=${this.hass}
        .historyData=${this.history}
        .startTime=${new Date(this.raw[0]?.[0] ?? Date.now())}
        .endTime=${new Date(this.raw.at(-1)?.[0] ?? Date.now())}
        .clickForMoreInfo=${false}
        sync-charts
      ></state-history-charts>
    </div>`;
  }

  static override styles = [
    PICKER_STYLES,
    css`
      :host {
        display: block;
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: center;
        margin: 8px 0;
      }
      .note {
        color: var(--secondary-text-color);
      }
      table {
        border-collapse: collapse;
        font-family: var(--code-font-family, monospace);
        font-size: 0.9em;
      }
      th,
      td {
        padding: 2px 8px;
        text-align: left;
      }
      td.number {
        text-align: right;
      }
      tbody tr {
        cursor: pointer;
      }
      tbody tr:hover,
      tr.on {
        background: var(--secondary-background-color, #eee);
      }
      .byte {
        font: inherit;
        margin: 1px;
        padding: 0 4px;
        border: 1px solid var(--divider-color, #ccc);
        border-radius: 4px;
        background: none;
        color: inherit;
        cursor: pointer;
      }
      .byte.unknown {
        font-weight: bold;
        border-color: var(--warning-color, orange);
      }
      .byte.known {
        color: var(--secondary-text-color);
      }
      .detail h3 {
        margin: 16px 0 4px;
      }
      .compare > span {
        display: block;
        margin: 12px 0 4px;
        font-weight: 500;
      }
      state-history-charts {
        display: block;
        margin-top: 8px;
      }
    `,
  ];
}
