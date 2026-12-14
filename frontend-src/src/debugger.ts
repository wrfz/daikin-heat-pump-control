import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { property, query, state } from "lit/decorators.js";

import { bundleLanguage, localize, ownValueName } from "./localize";
import {
  DEFAULT_SPAN,
  SPANS,
  formatMoment,
  recordingTime,
  spanText,
  viewRange,
  type StoreState,
  type TimeRange,
} from "./store";
import type { HomeAssistant, UnsubscribeFunc } from "./types";
import { updateNotice, updateNoticeStyles } from "./update";
import { DOMAIN } from "./view";

export type DebugBus = "can" | "uart";

/** A decoded value of a log line. */
export interface DebugValue {
  key: string;
  /** Translation key of the entity name, empty without an entity. */
  name: string;
  value: string;
  /** True for a value of the table that this unit has not shown yet. */
  unconfirmed?: boolean;
}

/** A line of the bus log (WebSocket `debug/lines`). */
export interface DebugLine {
  bus: DebugBus;
  /**
   * `calc`: values the integration computed from the bus values; `state`:
   * the state of the integration itself (switches, options, other entities).
   */
  dir: "rx" | "tx" | "event" | "calc" | "state";
  /** Home Assistant time in ms. */
  time: number;
  /** ESP time in ms; not with `state`. */
  esp?: number;
  data?: string;
  can_id?: string;
  values?: DebugValue[];
  event?: {
    kind: string;
    key?: string;
    register?: string;
    count?: number;
  };
}

/** What a register answered in the survey. */
export interface SurveyEntry {
  result: "answer" | "nak" | "none";
  data?: string;
  length?: number;
  checksum_ok?: boolean;
}

/** A finished survey of the UART registers. */
export interface Survey {
  at: string;
  protocol: string;
  registers: Record<string, SurveyEntry>;
}

/** The heat pump and the bridges (WebSocket `debug/info`, head of a log). */
export interface DebugDevice {
  integration?: string | null;
  indoor_unit?: string | null;
  /** Label of the indoor unit of the selection. */
  indoor_unit_name?: string | null;
  outdoor_unit?: string | null;
  uart_protocol?: string | null;
  uart_detected_protocol?: string | null;
  indoor_unit_protocol?: string | null;
  rocon_software?: string | null;
  rocon_c0b4?: number | null;
  master?: boolean | null;
  bridges?: {
    name: string;
    buses: string[];
    bridge?: string | null;
    esphome?: string | null;
  }[];
  survey?: Survey | null;
}

type Localize = (key: string) => string;

const pad = (value: number, length = 2): string =>
  String(value).padStart(length, "0");

/** Local time of a line as `HH:MM:SS.mmm`. */
export function formatTime(time: number): string {
  const date = new Date(time);
  return (
    `${pad(date.getHours())}:${pad(date.getMinutes())}:` +
    `${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`
  );
}

/** Text of an event, with the value, register or count it names. */
export function eventText(
  language: string,
  event: NonNullable<DebugLine["event"]>,
): string {
  const target =
    event.key ?? (event.register !== undefined ? `0x${event.register}` : "");
  return localize(language, `debugger.event_${event.kind}`)
    .replace("{target}", target)
    .replace("{count}", String(event.count ?? ""))
    .replace(/[:\s]+$/, "");
}

/**
 * One line of text as the list and the copy show it. Values are named by
 * `entityName` (the entity name of the integration); without a name, or
 * with the default, by their key.
 */
export function formatLine(
  line: DebugLine,
  language: string,
  entityName: Localize = () => "",
): string {
  const parts = [
    formatTime(line.time),
    line.esp === undefined ? "[–]" : `[${line.esp}]`,
    line.bus.toUpperCase().padEnd(4),
    line.dir === "event" ? "--" : line.dir.toUpperCase(),
  ];
  if (line.can_id !== undefined) parts.push(line.can_id);
  if (line.data !== undefined) parts.push(line.data);
  let text = parts.join(" ");
  for (const value of line.values ?? []) {
    const name =
      (value.name && entityName(value.name)) ||
      ownValueName(language, value.key) ||
      value.key;
    text += ` | ${name}: ${value.value}${value.unconfirmed ? " (?)" : ""}`;
  }
  if (line.event) text += ` | ${eventText(language, line.event)}`;
  return text;
}

/** Whether a line is a fault rather than plain traffic. */
export function isWarning(line: DebugLine): boolean {
  const kind = line.event?.kind;
  return (
    kind !== undefined &&
    kind !== "detection" &&
    kind !== "unknown" &&
    !kind.startsWith("survey_")
  );
}

/** Lines of text of the head of a copy: models, selection, bridges and survey. */
export function formatDevice(
  device: DebugDevice | undefined,
  language: string,
): string[] {
  const t = (key: string): string => localize(language, `debugger.${key}`);
  if (!device) return [];
  const value = (text: string | null | undefined): string =>
    text || t("device_unknown");
  const masterText = (master: boolean | null | undefined): string =>
    master === true
      ? t("yes")
      : master === false
        ? t("no")
        : t("device_unknown");
  const protocol =
    `${value(device.uart_protocol)}` +
    (device.uart_detected_protocol
      ? ` (${t("device_detected")} ${device.uart_detected_protocol})`
      : device.indoor_unit_protocol
        ? ` (${t("device_from_indoor")} ${device.indoor_unit_protocol})`
        : "");
  const lines = [
    `${t("device_indoor")}: ` +
      `${value(device.indoor_unit_name ?? device.indoor_unit)} · ` +
      `${t("device_outdoor")}: ${value(device.outdoor_unit)} · ` +
      `${t("device_protocol")}: ${protocol} · ` +
      `${t("device_master")}: ${masterText(device.master)}`,
    [
      `${t("device_integration")} ${value(device.integration)}`,
      ...(device.rocon_software
        ? [`${t("device_controller")} ${device.rocon_software}`]
        : []),
      ...(device.bridges ?? []).map(
        (bridge) =>
          `${bridge.name} (${bridge.buses.join("+").toUpperCase()}): ` +
          `${t("device_bridge")} ${value(bridge.bridge)}, ` +
          `ESPHome ${value(bridge.esphome)}`,
      ),
    ].join(" · "),
  ];
  const survey = device.survey;
  if (survey) {
    const entries = Object.values(survey.registers);
    const count = (result: string): number =>
      entries.filter((entry) => entry.result === result).length;
    lines.push(
      t("device_survey")
        .replace("{at}", new Date(survey.at).toLocaleString())
        .replace("{answer}", String(count("answer")))
        .replace("{nak}", String(count("nak")))
        .replace("{none}", String(count("none"))),
    );
  } else {
    lines.push(t("device_no_survey"));
  }
  return lines;
}

/** Key of the panel settings in the local storage of the browser. */
export const SETTINGS_KEY = "daikin_heat_pump_control.debugger";

/** The tabs of the page. */
export type Tab = "log" | "charts";

/** The filters and the tab of the page; kept per browser. */
export interface DebuggerSettings {
  can: boolean;
  uart: boolean;
  /** Show the lines of computed values in the log. */
  calc: boolean;
  newestFirst: boolean;
  tab: Tab;
  /** Length of the time span (ms); null: the whole store. */
  span: number | null;
}

const DEFAULT_SETTINGS: DebuggerSettings = {
  can: true,
  uart: true,
  calc: true,
  newestFirst: true,
  tab: "charts",
  span: DEFAULT_SPAN,
};

type Flag = "can" | "uart" | "calc" | "newestFirst";

/** Return the stored settings; missing or broken entries get the default. */
export function loadSettings(
  storage: Storage = localStorage,
): DebuggerSettings {
  let stored: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(storage.getItem(SETTINGS_KEY) ?? "{}");
    if (parsed && typeof parsed === "object") {
      stored = parsed as Record<string, unknown>;
    }
  } catch {
    // Unreadable: the defaults apply.
  }
  const flag = (key: Flag): boolean =>
    typeof stored[key] === "boolean" ? stored[key] : DEFAULT_SETTINGS[key];
  return {
    can: flag("can"),
    uart: flag("uart"),
    calc: flag("calc"),
    newestFirst: flag("newestFirst"),
    tab: stored.tab === "log" ? "log" : "charts",
    // only a length the page offers; null for the whole store
    span:
      stored.span === null
        ? null
        : typeof stored.span === "number" && SPANS.includes(stored.span)
          ? stored.span
          : DEFAULT_SPAN,
  };
}

/** Store the settings; a browser without storage keeps them for the page only. */
export function saveSettings(
  settings: DebuggerSettings,
  storage: Storage = localStorage,
): void {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or blocked.
  }
}

/** The bytes of a log file compressed with gzip (as they are or compressed). */
export async function gzipped(file: Blob): Promise<Blob> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) return file;
  const stream = file.stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

/** Lines of a page of the list. */
export const PAGE = 200;
/** While the list follows the store it keeps at most this many lines. */
export const MAX_SHOWN = 2000;

/** CSS classes of a line in the list. */
export function lineClass(line: DebugLine): string {
  return `line ${line.dir}${isWarning(line) ? " warning" : ""}`;
}

/** A page of lines (WebSocket `debug/lines`). */
interface LinesPage {
  lines: DebugLine[];
  more_before: boolean;
  more_after: boolean;
}

/**
 * Sidebar panel of the debugger (administrators only): a view on the data
 * store of the integration. The source bar says what the store holds, the
 * time span filters both tabs, the tab "Log" shows the lines, "Charts" the
 * values; below the archive of the recordings.
 */
export class DaikinDebuggerPanel extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ type: Boolean }) narrow = false;

  private settings = loadSettings();

  @state() private buses: DebugBus[] = [];
  /** True in a development build of Home Assistant. */
  @state() private dev = false;
  /** Version of the frontend files the integration serves. */
  @state() private frontend: string | null = null;
  @state() private notLoaded = false;
  @state() private store?: StoreState;
  @state() private storeError?: string;
  @state() private show: Record<DebugBus, boolean> = {
    can: this.settings.can,
    uart: this.settings.uart,
  };
  @state() private newestFirst = this.settings.newestFirst;
  @state() private calc = this.settings.calc;
  @state() private tab: Tab = this.settings.tab;
  @state() private filter = "";
  /** Length of the time span (ms); undefined: the whole store. */
  @state() private span?: number = this.settings.span ?? undefined;
  /** End of the time span; undefined: the newest line (following). */
  @state() private end?: number;
  /** The time span was held by scrolling the list. */
  @state() private heldByScroll = false;
  /** Lines of the store when the time span was held. */
  @state() private heldLines = 0;
  /** The loaded lines of the list, oldest first. */
  @state() private lines: DebugLine[] = [];
  /** Older lines in the time span can be loaded. */
  @state() private moreOlder = false;
  @state() private loadingLines = false;
  /** The file being imported. */
  @state() private importing?: string;
  /** A message under the source bar: `ok` or `error` with its text. */
  @state() private notice?: { kind: "ok" | "error"; text: string };
  @state() private copied = false;

  @query(".list") private list?: HTMLElement;
  @query(".import-file") private importFile?: HTMLInputElement;

  private started = false;
  private unsubscribeStore?: Promise<UnsubscribeFunc | undefined>;
  private unsubscribeLines?: Promise<UnsubscribeFunc | undefined>;
  /** What the live lines were subscribed with. */
  private linesKey?: string;
  /** What the list was loaded for. */
  private loadedKey?: string;
  private loadRequest = 0;
  private filterTimer?: ReturnType<typeof setTimeout>;
  /** The list was scrolled by the page itself, not by the user. */
  private ownScroll = false;

  private get language(): string {
    return bundleLanguage(this.hass?.locale?.language ?? this.hass?.language);
  }

  private t(key: string): string {
    return localize(this.language, `debugger.${key}`);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.started) this.subscribeStore();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    void this.unsubscribeStore?.then((unsubscribe) => unsubscribe?.());
    this.unsubscribeStore = undefined;
    this.stopLines();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("hass") && this.hass && !this.started) {
      this.started = true;
      void this.hass.loadBackendTranslation?.("entity", DOMAIN);
      void this.loadInfo();
      this.subscribeStore();
    }
  }

  protected override updated(): void {
    this.followLines();
    if (this.tab === "log") this.loadIfNeeded();
    if (this.range.following && this.list) {
      // the newest lines in view, at the top or at the bottom
      const edge = this.newestFirst ? 0 : this.list.scrollHeight;
      if (Math.abs(this.list.scrollTop - edge) > 1) {
        this.ownScroll = true;
        this.list.scrollTop = edge;
      }
    }
  }

  /** Read the buses and whether this is a development build. */
  private loadInfo = async (): Promise<void> => {
    if (!this.hass) return;
    try {
      const result = await this.hass.callWS<{
        buses: DebugBus[];
        dev?: boolean;
        frontend?: string | null;
      }>({ type: `${DOMAIN}/debug/info` });
      this.buses = result.buses;
      this.dev = result.dev === true;
      this.frontend = result.frontend ?? null;
      this.notLoaded = false;
    } catch {
      this.notLoaded = true;
    }
  };

  private subscribeStore(): void {
    if (!this.hass || this.unsubscribeStore) return;
    this.unsubscribeStore = this.hass.connection
      .subscribeMessage<StoreState>((state) => this.onStore(state), {
        type: `${DOMAIN}/debug/store/subscribe`,
      })
      .catch((err: unknown) => {
        this.storeError = (err as { code?: string })?.code ?? "error";
        this.unsubscribeStore = undefined;
        return undefined;
      });
  }

  private onStore(state: StoreState): void {
    const previous = this.store;
    this.store = state;
    this.storeError = undefined;
    // emptied or replaced: the list starts again, following
    if (
      previous &&
      (previous.source !== state.source ||
        previous.name !== state.name ||
        state.lines < previous.lines)
    ) {
      this.end = undefined;
      this.heldByScroll = false;
      this.loadedKey = undefined;
    }
  }

  private save(): void {
    this.settings = {
      can: this.show.can,
      uart: this.show.uart,
      calc: this.calc,
      newestFirst: this.newestFirst,
      tab: this.tab,
      span: this.span ?? null,
    };
    saveSettings(this.settings);
  }

  // ---------------------------------------------------------------- time

  private get range(): TimeRange {
    return viewRange(this.store, this.span, this.end);
  }

  /** Buses shown: checked; a bus neither set up nor in the store is left out. */
  private get shownBuses(): DebugBus[] {
    return (["can", "uart"] as const).filter((bus) => this.show[bus]);
  }

  private chooseSpan(span: number | undefined): void {
    this.span = span;
    this.save();
    this.follow();
  }

  /** Follow the newest line again. */
  private follow = (): void => {
    this.end = undefined;
    this.heldByScroll = false;
    this.loadedKey = undefined;
  };

  /** Hold the time span where it is; the store goes on. */
  private hold(byScroll: boolean): void {
    if (!this.range.following) return;
    this.end = this.range.end;
    this.heldByScroll = byScroll;
    this.heldLines = this.store?.lines ?? 0;
    // held while reading: the list stays as it is
    if (byScroll) this.loadedKey = this.listKey;
  }

  /** Move the time span by its length; at the newest line it follows again. */
  private page(direction: -1 | 1): void {
    const range = this.range;
    const length = this.span ?? range.end - range.start;
    if (range.following) this.hold(false);
    this.heldByScroll = false;
    const end = range.end + direction * length;
    if (direction > 0 && end >= (this.store?.last ?? end)) {
      this.follow();
      return;
    }
    this.end = end;
    this.loadedKey = undefined;
  }

  /** Lines that came into the store since the time span was held. */
  private get newLines(): number {
    if (this.range.following || !this.isLive) return 0;
    return Math.max(0, (this.store?.lines ?? 0) - this.heldLines);
  }

  private get isLive(): boolean {
    return this.store?.source === "live" && this.store.recording === true;
  }

  // ---------------------------------------------------------------- list

  /** Load the newest page of the time span when what it shows changed. */
  private loadIfNeeded(): void {
    if (!this.hass || !this.store) return;
    const key = this.listKey;
    if (key === this.loadedKey) return;
    this.loadedKey = key;
    void this.loadPage(undefined);
  }

  /** What the list shows: filters, time span and source. */
  private get listKey(): string {
    const range = this.range;
    return JSON.stringify([
      this.shownBuses,
      this.calc,
      this.filter.trim(),
      this.span,
      range.following ? null : range.end,
      this.store?.source,
      this.store?.name,
    ]);
  }

  /** Load the page before `before` (undefined: the newest of the span). */
  private async loadPage(before: number | undefined): Promise<void> {
    if (!this.hass) return;
    const range = this.range;
    const request = ++this.loadRequest;
    this.loadingLines = true;
    try {
      const page = await this.hass.callWS<LinesPage>({
        type: `${DOMAIN}/debug/lines`,
        limit: PAGE,
        buses: this.shownBuses,
        ...(this.calc ? {} : { calc: false }),
        ...(this.filter.trim() ? { text: this.filter.trim() } : {}),
        ...(before !== undefined
          ? { before }
          : range.following
            ? {}
            : { before: range.end + 1 }),
      });
      if (request !== this.loadRequest) return;
      const inSpan = page.lines.filter((line) => line.time >= range.start);
      this.lines = before === undefined ? inSpan : [...inSpan, ...this.lines];
      this.moreOlder = page.more_before && inSpan.length === page.lines.length;
    } catch {
      if (request === this.loadRequest) this.lines = [];
    } finally {
      if (request === this.loadRequest) this.loadingLines = false;
    }
  }

  private loadOlder(): void {
    const oldest = this.lines[0];
    if (oldest) void this.loadPage(oldest.time);
  }

  private stopLines(): void {
    void this.unsubscribeLines?.then((unsubscribe) => unsubscribe?.());
    this.unsubscribeLines = undefined;
    this.linesKey = undefined;
  }

  /** Take the new live lines while the list shows the newest. */
  private followLines(): void {
    const hass = this.hass;
    const wanted =
      this.tab === "log" && this.range.following && this.isLive && hass;
    const key = JSON.stringify([
      this.shownBuses,
      this.calc,
      this.filter.trim(),
    ]);
    if (!wanted) {
      if (this.unsubscribeLines) this.stopLines();
      return;
    }
    if (this.unsubscribeLines && key === this.linesKey) return;
    this.stopLines();
    this.linesKey = key;
    this.unsubscribeLines = wanted.connection
      .subscribeMessage<{
        lines: DebugLine[];
      }>((message) => this.addLines(message.lines), {
        type: `${DOMAIN}/debug/lines/subscribe`,
        buses: this.shownBuses,
        ...(this.calc ? {} : { calc: false }),
        ...(this.filter.trim() ? { text: this.filter.trim() } : {}),
      })
      .catch(() => undefined);
  }

  private addLines(lines: DebugLine[]): void {
    if (!this.range.following) return;
    const start = this.range.start;
    let all = [...this.lines, ...lines].filter((line) => line.time >= start);
    if (all.length > MAX_SHOWN) {
      all = all.slice(-MAX_SHOWN);
      this.moreOlder = true;
    }
    this.lines = all;
  }

  /** Scrolling away from the newest lines holds the time span; back follows. */
  private onScroll(): void {
    const list = this.list;
    if (!list) return;
    if (this.ownScroll) {
      this.ownScroll = false;
      return;
    }
    const atNewest = this.newestFirst
      ? list.scrollTop <= 2
      : list.scrollTop + list.clientHeight >= list.scrollHeight - 2;
    if (!atNewest && this.range.following) this.hold(true);
    else if (atNewest && !this.range.following && this.heldByScroll)
      this.follow();
  }

  private entityName = (key: string): string =>
    this.hass?.localize?.(key) ?? "";

  /** The loaded lines as text, in the order of the list. */
  private get shown(): { line: DebugLine; text: string }[] {
    const shown = this.lines.map((line) => ({
      line,
      text: formatLine(line, this.language, this.entityName),
    }));
    return this.newestFirst ? shown.reverse() : shown;
  }

  private get head(): string[] {
    return formatDevice(
      this.store?.device as DebugDevice | undefined,
      this.language,
    );
  }

  private async copy(): Promise<void> {
    const text = [...this.head, ...this.shown.map(({ text }) => text)].join(
      "\n",
    );
    try {
      await navigator.clipboard.writeText(text);
      this.copied = true;
      setTimeout(() => {
        this.copied = false;
      }, 2000);
    } catch {
      this.copied = false;
    }
  }

  // ------------------------------------------------------------- actions

  private async call(
    message: Record<string, unknown>,
    done?: string,
  ): Promise<boolean> {
    if (!this.hass) return false;
    try {
      await this.hass.callWS(message);
      this.notice = done ? { kind: "ok", text: done } : undefined;
      return true;
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "failed";
      this.notice = { kind: "error", text: this.errorText(code) };
      return false;
    }
  }

  private errorText(code: string): string {
    const text = localize(this.language, `debugger.store_error_${code}`);
    return text.startsWith("debugger.")
      ? this.t("store_error_failed").replace("{code}", code)
      : text;
  }

  private record(on: boolean): void {
    void this.call({ type: `${DOMAIN}/debug/store/record`, on });
  }

  private clear(): void {
    this.follow();
    void this.call({ type: `${DOMAIN}/debug/store/clear` });
  }

  private async saveAsRecording(): Promise<void> {
    await this.call({ type: `${DOMAIN}/debug/store/save` }, this.t("saved"));
  }

  private async export(): Promise<void> {
    if (!this.hass) return;
    try {
      const signed = await this.hass.callWS<{ path: string }>({
        type: "auth/sign_path",
        path: `/api/${DOMAIN}/debug/export`,
      });
      const link = document.createElement("a");
      link.href = signed.path;
      link.click();
    } catch {
      this.notice = { kind: "error", text: this.errorText("failed") };
    }
  }

  private chooseImport(): void {
    this.importFile?.click();
  }

  /** Load a log file into the data store (it replaces what the store holds). */
  private async import(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !this.hass?.fetchWithAuth) return;
    this.importing = file.name;
    this.notice = undefined;
    try {
      const response = await this.hass.fetchWithAuth(
        `/api/${DOMAIN}/debug/import?name=${encodeURIComponent(file.name)}`,
        { method: "POST", body: await gzipped(file) },
      );
      if (!response.ok) {
        const code = (await response.text()) || String(response.status);
        this.notice = {
          kind: "error",
          text: this.t("import_failed")
            .replace("{file}", file.name)
            .replace("{reason}", this.errorText(code)),
        };
        return;
      }
      this.follow();
    } catch {
      this.notice = {
        kind: "error",
        text: this.t("import_failed")
          .replace("{file}", file.name)
          .replace("{reason}", this.errorText("failed")),
      };
    } finally {
      this.importing = undefined;
    }
  }

  // -------------------------------------------------------------- render

  private renderSource() {
    const store = this.store;
    if (!store) return nothing;
    const busy = this.importing !== undefined;
    const time = (at: number | null) =>
      at === null ? "–" : formatMoment(at, this.language);
    const meta = `${store.lines.toLocaleString(this.language)} ${this.t(
      "source_lines",
    )}${store.first !== null ? ` · ${time(store.first)} – ${time(store.last)}` : ""}`;
    let title;
    let recording = html``;
    let actions;
    if (store.source === "live") {
      title = html`<span class="source-title">${this.t("source_live")}</span>`;
      recording = store.recording
        ? html`<span class="recording"
              ><span class="dot rec"></span>${this.t("recording_on")}${
                store.recording_locked
                  ? html` <span class="muted"
                      >(${this.t("recording_locked")})</span
                    >`
                  : nothing
              }</span
            >
            <button
              type="button"
              class="record-stop"
              ?disabled=${busy || store.recording_locked}
              @click=${() => this.record(false)}
            >
              ${this.t("recording_stop_button")}
            </button>`
        : html`<span class="recording"
              ><span class="dot stop"></span>${this.t("recording_off")}</span
            >
            <button
              type="button"
              class="record-start filled"
              ?disabled=${busy}
              @click=${() => this.record(true)}
            >
              ${this.t("recording_start_button")}
            </button>`;
      actions = html`<button
        type="button"
        class="save"
        ?disabled=${busy || store.lines === 0 || store.recording_locked}
        title=${this.t("save_title")}
        @click=${this.saveAsRecording}
      >
        ${this.t("save")}
      </button>`;
    } else {
      const started = recordingTime(store.name ?? "");
      const what =
        store.source === "import"
          ? this.t("source_import").replace("{file}", store.name ?? "")
          : this.t("source_recording").replace(
              "{start}",
              started ? time(started.getTime()) : (store.name ?? ""),
            );
      title = html`<span class="source-title"
        ><span class="dot file"></span>${what}</span
      >`;
      actions = html`<button
        type="button"
        class="live-again filled"
        ?disabled=${busy}
        @click=${this.clear}
      >
        ${this.t("back_to_live")}
      </button>`;
    }
    return html`<div class="card source">
        <div class="row">
          ${title} ${recording}
          <span class="badge">${meta}</span>
          <span class="grow"></span>
          ${actions}
          <button
            type="button"
            class="import"
            ?disabled=${busy}
            @click=${this.chooseImport}
          >
            ${this.t("import")}
          </button>
          <input
            class="import-file"
            type="file"
            accept=".json,.gz,application/json,application/gzip"
            hidden
            @change=${this.import}
          />
          <button
            type="button"
            class="export"
            ?disabled=${busy || store.lines === 0}
            @click=${this.export}
          >
            ${this.t("export")}
          </button>
          ${
            store.source === "live"
              ? html`<button
                  type="button"
                  class="clear"
                  ?disabled=${busy}
                  @click=${this.clear}
                >
                  ${this.t("clear")}
                </button>`
              : nothing
          }
        </div>
      </div>
      ${
        this.importing
          ? html`<div class="info">
              ${this.t("importing").replace("{file}", this.importing)}
            </div>`
          : nothing
      }
      ${
        this.notice
          ? html`<div class="info ${this.notice.kind}">
              ${this.notice.text}
            </div>`
          : nothing
      }`;
  }

  private renderTime() {
    const store = this.store;
    if (!store) return nothing;
    const range = this.range;
    const whole = this.span === undefined;
    const first = store.first ?? range.start;
    const fresh = this.newLines;
    return html`<div class="card time">
      <div class="row">
        <span class="muted">${this.t("time_span")}</span>
        ${SPANS.map(
          (span) =>
            html`<button
              type="button"
              class="span ${span === this.span ? "chosen" : ""}"
              @click=${() => this.chooseSpan(span)}
            >
              ${span === undefined ? this.t("time_whole") : spanText(span)}
            </button>`,
        )}
      </div>
      <div class="row">
        <button
          type="button"
          class="previous"
          ?disabled=${whole || range.start <= first}
          @click=${() => this.page(-1)}
        >
          ◀
        </button>
        <span class="range"
          >${
            store.first === null
              ? "–"
              : `${formatMoment(range.start, this.language)} – ${formatMoment(
                  range.end,
                  this.language,
                )}`
          }</span
        >
        <button
          type="button"
          class="next"
          ?disabled=${range.following}
          @click=${() => (whole ? this.follow() : this.page(1))}
        >
          ▶
        </button>
        ${
          range.following && this.isLive
            ? html`<span class="live">● ${this.t("time_live")}</span>`
            : nothing
        }
        ${
          !range.following && this.isLive
            ? html`<span class="held"
                  >⏸
                  ${this.t("time_held").replace(
                    "{count}",
                    fresh.toLocaleString(this.language),
                  )}</span
                >
                <button
                  type="button"
                  class="newest filled"
                  @click=${this.follow}
                >
                  ${this.t("time_newest")}
                </button>`
            : nothing
        }
      </div>
    </div>`;
  }

  private checkbox(bus: DebugBus) {
    const present =
      this.buses.includes(bus) || (this.store?.buses ?? []).includes(bus);
    return html`<label class=${present ? "" : "absent"}>
      <input
        type="checkbox"
        class="bus-${bus}"
        .checked=${this.show[bus]}
        ?disabled=${!present}
        @change=${(event: Event) => {
          this.show = {
            ...this.show,
            [bus]: (event.target as HTMLInputElement).checked,
          };
          this.save();
        }}
      />
      ${bus.toUpperCase()}
    </label>`;
  }

  private renderFilters() {
    return html`<div class="row filters">
      ${
        this.tab === "log"
          ? html`${this.checkbox("can")} ${this.checkbox("uart")}
              <input
                class="filter"
                type="search"
                .value=${this.filter}
                placeholder=${this.t("filter")}
                @input=${(event: Event) => {
                  const value = (event.target as HTMLInputElement).value;
                  clearTimeout(this.filterTimer);
                  this.filterTimer = setTimeout(() => {
                    this.filter = value;
                  }, 300);
                }}
              />`
          : nothing
      }
      ${
        this.tab === "log"
          ? html`<label>
                <input
                  type="checkbox"
                  class="calc"
                  .checked=${this.calc}
                  @change=${(event: Event) => {
                    this.calc = (event.target as HTMLInputElement).checked;
                    this.save();
                  }}
                />
                ${this.t("calc")}
              </label>
              <label>
                <input
                  type="checkbox"
                  class="newest-first"
                  .checked=${this.newestFirst}
                  @change=${(event: Event) => {
                    this.newestFirst = (
                      event.target as HTMLInputElement
                    ).checked;
                    this.save();
                  }}
                />
                ${this.t("newest_first")}
              </label>
              <span class="grow"></span>
              <button type="button" class="copy" @click=${this.copy}>
                ${this.copied ? this.t("copied") : this.t("copy")}
              </button>`
          : nothing
      }
    </div>`;
  }

  private renderLog() {
    const shown = this.shown;
    const range = this.range;
    const atStart = range.start <= (this.store?.first ?? range.start);
    const older = this.moreOlder
      ? html`<div class="line more" @click=${this.loadOlder}>
          ${this.newestFirst ? "▼" : "▲"} ${this.t("older")}
        </div>`
      : shown.length
        ? html`<div class="line end">
            ${atStart ? this.t("start_of_store") : this.t("start_of_span")}
          </div>`
        : nothing;
    const fresh = this.newLines;
    const jump =
      !range.following && this.isLive
        ? html`<button
            type="button"
            class="jump ${this.newestFirst ? "top" : "bottom"} filled"
            @click=${this.follow}
          >
            ${this.newestFirst ? "▲" : "▼"} ${this.t("time_newest")}
            (${fresh.toLocaleString(this.language)})
          </button>`
        : nothing;
    const body = shown.length
      ? shown.map(
          // No whitespace around the text: the line keeps it (pre).
          ({ line, text }) => html`<div class=${lineClass(line)}>${text}</div>`,
        )
      : html`<div class="empty">
          ${this.loadingLines ? this.t("loading") : this.t("empty")}
        </div>`;
    return html`<div class="head">
        ${this.head.map((text) => html`<div class="line device">${text}</div>`)}
      </div>
      <div class="status">
        ${this.t("lines_loaded").replace(
          "{count}",
          shown.length.toLocaleString(this.language),
        )}
      </div>
      <div class="listwrap">
        ${jump}
        <div class="list" @scroll=${this.onScroll}>
          ${this.newestFirst ? html`${body}${older}` : html`${older}${body}`}
        </div>
      </div>`;
  }

  protected override render() {
    const store = this.store;
    return html`
      <div class="toolbar">
        <ha-menu-button
          .hass=${this.hass}
          .narrow=${this.narrow}
        ></ha-menu-button>
        <div class="title">Debugger</div>
      </div>
      <div class="page">
        ${updateNotice(this.language, this.frontend)}
        ${this.notLoaded ? html`<p class="note">${this.t("not_loaded")}</p>` : nothing}
        ${
          this.storeError
            ? html`<p class="note">${this.errorText(this.storeError)}</p>`
            : nothing
        }
        ${this.renderSource()} ${this.renderTime()}
        ${
          store
            ? html`<div class="card views">
                <div class="tabs">
                  ${(["charts", "log"] as const).map(
                    (tab) =>
                      html`<button
                        type="button"
                        class="tab tab-${tab} ${this.tab === tab ? "on" : ""}"
                        @click=${() => {
                          this.tab = tab;
                          this.save();
                        }}
                      >
                        ${this.t(`tab_${tab}`)}
                      </button>`,
                  )}
                </div>
                ${this.renderFilters()}
                ${
                  this.tab === "log"
                    ? this.renderLog()
                    : html`<daikin-debugger-charts
                        .hass=${this.hass}
                        .store=${store}
                        .range=${this.range}
                      ></daikin-debugger-charts>`
                }
              </div>`
            : nothing
        }
        <daikin-debugger-recordings
          .hass=${this.hass}
          .loaded=${store?.source === "recording" ? (store.name ?? undefined) : undefined}
        ></daikin-debugger-recordings>
        ${
          this.dev && this.buses.includes("can")
            ? html`<daikin-debugger-can-send
                .hass=${this.hass}
              ></daikin-debugger-can-send>`
            : nothing
        }
      </div>
    `;
  }

  static override styles = [
    updateNoticeStyles,
    css`
      :host {
        display: block;
        height: 100vh;
        overflow-y: auto;
        background: var(--primary-background-color);
        color: var(--primary-text-color);
      }
      .toolbar {
        position: sticky;
        top: 0;
        z-index: 3;
        display: flex;
        align-items: center;
        height: var(--header-height, 56px);
        padding: 0 12px;
        box-sizing: border-box;
        background: var(--app-header-background-color, var(--primary-color));
        color: var(--app-header-text-color, var(--text-primary-color));
        border-bottom: var(--app-header-border-bottom, none);
      }
      .title {
        flex: 1;
        margin-left: 12px;
        font-size: 20px;
      }
      .page {
        padding: 12px 16px 24px;
      }
      .card {
        background: var(--card-background-color);
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        padding: 10px 14px;
        margin-bottom: 10px;
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 12px;
      }
      .time .row + .row {
        margin-top: 8px;
      }
      .grow {
        flex: 1;
      }
      .muted {
        color: var(--secondary-text-color);
      }
      .source-title {
        font-size: 16px;
        font-weight: 500;
      }
      .dot {
        display: inline-block;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        margin-right: 4px;
        vertical-align: -1px;
      }
      .dot.rec {
        background: var(--error-color, #db4437);
      }
      .dot.stop {
        background: var(--secondary-text-color);
        border-radius: 2px;
      }
      .dot.file {
        background: var(--primary-color);
        border-radius: 2px;
      }
      .badge {
        font-size: 12px;
        padding: 2px 8px;
        border-radius: 10px;
        background: var(--secondary-background-color);
        color: var(--secondary-text-color);
      }
      .info {
        padding: 8px 12px;
        border-radius: 6px;
        margin-bottom: 10px;
        background: var(--secondary-background-color);
      }
      .info.error {
        color: var(--error-color, #db4437);
      }
      .info.ok {
        color: var(--success-color, #43a047);
      }
      .note {
        color: var(--error-color);
      }
      label {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        cursor: pointer;
      }
      label.absent {
        color: var(--disabled-text-color);
        cursor: default;
      }
      button {
        font: inherit;
        padding: 6px 14px;
        border-radius: 18px;
        border: 1px solid var(--divider-color);
        background: none;
        color: var(--primary-color);
        cursor: pointer;
      }
      button:disabled {
        color: var(--disabled-text-color, #9e9e9e);
        opacity: 0.55;
        cursor: default;
      }
      button.filled,
      .span.chosen {
        background: var(--primary-color);
        color: var(--text-primary-color, #fff);
        border-color: var(--primary-color);
      }
      .time button {
        padding: 3px 10px;
      }
      .range {
        font-variant-numeric: tabular-nums;
      }
      .live {
        color: var(--error-color, #db4437);
        font-weight: 500;
      }
      .held {
        color: var(--warning-color, #ffa600);
        font-weight: 500;
      }
      .tabs {
        display: flex;
        border-bottom: 1px solid var(--divider-color);
        margin: 0 0 10px;
      }
      .tab {
        border: none;
        border-bottom: 2px solid transparent;
        border-radius: 0;
        color: var(--secondary-text-color);
        font-weight: 500;
        text-transform: uppercase;
        padding: 10px 18px;
      }
      .tab.on {
        color: var(--primary-color);
        border-bottom-color: var(--primary-color);
      }
      .filters {
        margin-bottom: 8px;
      }
      .filter {
        flex: 1;
        min-width: 160px;
        font: inherit;
        padding: 6px 10px;
        border-radius: 6px;
        border: 1px solid var(--divider-color);
        background: var(--card-background-color);
        color: var(--primary-text-color);
      }
      .status {
        color: var(--secondary-text-color);
        font-size: 13px;
        margin: 4px 0 6px;
      }
      .head {
        font-family: var(--code-font-family, monospace);
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      .listwrap {
        position: relative;
      }
      .jump {
        position: absolute;
        left: 50%;
        transform: translateX(-50%);
        z-index: 2;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
      }
      .jump.top {
        top: 10px;
      }
      .jump.bottom {
        bottom: 10px;
      }
      .list {
        height: 60vh;
        min-height: 240px;
        overflow: auto;
        padding: 8px;
        border-radius: 8px;
        border: 1px solid var(--divider-color);
        background: var(--primary-background-color);
        font-family: var(--code-font-family, monospace);
        font-size: 12px;
        line-height: 1.35;
      }
      .line {
        white-space: pre;
      }
      .line.tx {
        color: var(--secondary-text-color);
      }
      .line.calc {
        color: var(--primary-color);
      }
      .line.warning {
        color: var(--error-color);
      }
      .line.more {
        color: var(--primary-color);
        cursor: pointer;
        text-align: center;
        padding: 4px;
      }
      .line.end {
        color: var(--secondary-text-color);
        text-align: center;
        padding: 4px;
      }
      .empty {
        color: var(--secondary-text-color);
      }
    `,
  ];
}
