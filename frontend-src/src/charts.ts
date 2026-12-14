import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";

import { bundleLanguage, localize, ownValueName } from "./localize";
import {
  arrangeRegister,
  frameRegister,
  loadRegisterSettings,
  type DaikinRegisterArea,
  type DecodedRegister,
} from "./registers";
import type { StoreState, StoreValue, TimeRange } from "./store";
import type { HassEntity, HomeAssistant } from "./types";
import { PICKER_STYLES } from "./value-picker";
import { DOMAIN } from "./view";

/** Elements of the Home Assistant frontend that draw the charts. */
const CHART_ELEMENTS = ["state-history-charts"];

interface CardHelpers {
  createCardElement(config: Record<string, unknown>): HTMLElement;
}

interface Scope {
  loadCardHelpers?: () => Promise<CardHelpers>;
}

type PanelRoutes = Record<
  string,
  { load?: () => Promise<unknown> } | undefined
>;

/**
 * Load panels of Home Assistant by their type: the router of the frontend
 * (`partial-panel-resolver`) knows how to load each one.
 */
async function loadPanels(components: string[]): Promise<void> {
  const resolver = document.createElement("partial-panel-resolver") as
    | (HTMLElement & {
        _getRoutes?: (panels: Record<string, unknown>) => {
          routes?: PanelRoutes;
        };
      })
    | undefined;
  const panels = Object.fromEntries(
    components.map((name) => [name, { component_name: name, url_path: name }]),
  );
  const routes = resolver?._getRoutes?.(panels)?.routes ?? {};
  await Promise.all(components.map((name) => routes[name]?.load?.()));
}

/** Elements of the charts that are not defined. */
export function missingChartElements(): string[] {
  return CHART_ELEMENTS.filter((name) => !customElements.get(name));
}

/**
 * Load the history charts of Home Assistant. They are no public interface:
 * the history panel brings them; a history graph card (card helpers) as well.
 * Resolves to the elements still missing (empty: all there).
 */
export async function loadHaCharts(
  timeoutMs = 10000,
  scope: Scope = window as never,
): Promise<string[]> {
  if (missingChartElements().length === 0) return [];
  try {
    await loadPanels(["history"]);
    if (missingChartElements().length > 0) {
      const helpers = await scope.loadCardHelpers?.();
      helpers?.createCardElement({ type: "history-graph", entities: [] });
    }
    const missing = missingChartElements();
    await Promise.race([
      Promise.all(missing.map((name) => customElements.whenDefined(name))),
      new Promise((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  } catch (err) {
    console.warn("Daikin debugger: loading the charts failed", err);
  }
  return missingChartElements();
}

export type Point = [number, number | string | null];

/** Answer of `debug/series/get`. */
export interface SeriesAnswer {
  start: number;
  end: number;
  /** Times of the oldest and the newest line of the store. */
  first: number;
  last: number;
  series: Record<string, Point[]>;
}

/** History in the format of Home Assistant (`HistoryResult`). */
export interface HistoryData {
  line: {
    unit: string;
    identifier: string;
    data: {
      domain: string;
      entity_id: string;
      name: string;
      states: { state: string; last_changed: number }[];
    }[];
  }[];
  timeline: {
    entity_id: string;
    name: string;
    data: { state: string; state_localize: string; last_changed: number }[];
  }[];
}

/** Entity ID of a logged value in the charts (no real entity). */
export function chartEntityId(value: StoreValue): string {
  const domain = value.kind === "binary" ? "binary_sensor" : "sensor";
  const object = `${value.bus}_${value.key}`.toLowerCase().replace(/\W/g, "_");
  return `${domain}.daikin_log_${object}`;
}

/** Names and state texts of the values, in the language of the user. */
export interface ValueTexts {
  label(value: StoreValue): string;
  state(value: StoreValue, state: string): string;
  unknown: string;
}

/**
 * Turn the answer of the store into the history of Home Assistant: numbers as
 * lines, one chart per unit; on/off and texts as time lines, in the order of
 * the chosen values.
 */
export function buildHistory(
  values: StoreValue[],
  series: Record<string, Point[]>,
  texts: ValueTexts,
): HistoryData {
  const history: HistoryData = { line: [], timeline: [] };
  for (const value of values) {
    const points = series[value.id];
    if (!points) continue;
    const entityId = chartEntityId(value);
    const name = texts.label(value);
    if (value.kind === "number") {
      const unit = value.unit ?? "";
      let chart = history.line.find((item) => item.identifier === unit);
      if (!chart) {
        chart = { unit, identifier: unit, data: [] };
        history.line.push(chart);
      }
      chart.data.push({
        domain: "sensor",
        entity_id: entityId,
        name,
        states: points.map(([time, state]) => ({
          state: state === null ? "unknown" : String(state),
          last_changed: time,
        })),
      });
      continue;
    }
    history.timeline.push({
      entity_id: entityId,
      name,
      data: points.map(([time, state]) => ({
        state: state === null ? "unknown" : String(state),
        state_localize:
          state === null ? texts.unknown : texts.state(value, String(state)),
        last_changed: time,
      })),
    });
  }
  return history;
}

/**
 * States of the values of a history, as the charts of Home Assistant look
 * them up: without one a time line is drawn in the colour of "unavailable",
 * i.e. not at all. A text value is an enum with its states as options, so
 * that each state gets its own colour.
 */
export function historyStates(
  history: HistoryData,
): Record<string, HassEntity> {
  const states: Record<string, HassEntity> = {};
  for (const unit of history.line) {
    for (const entity of unit.data) {
      states[entity.entity_id] = {
        entity_id: entity.entity_id,
        state: entity.states.at(-1)?.state ?? "unknown",
        attributes: {
          friendly_name: entity.name,
          unit_of_measurement: unit.unit,
          state_class: "measurement",
        },
      };
    }
  }
  for (const entity of history.timeline) {
    const options = [...new Set(entity.data.map((item) => item.state))].filter(
      (state) => state !== "unknown",
    );
    const binary = entity.entity_id.startsWith("binary_sensor.");
    states[entity.entity_id] = {
      entity_id: entity.entity_id,
      state: entity.data.at(-1)?.state ?? "unknown",
      attributes: binary
        ? { friendly_name: entity.name }
        : { friendly_name: entity.name, device_class: "enum", options },
    };
  }
  return states;
}

/** A `context-request` event of the Lit context protocol. */
interface ContextRequest extends Event {
  context?: unknown;
  subscribe?: boolean;
  callback?: (value: unknown, unsubscribe?: () => void) => void;
}

/** Time between two reloads of the shown values while they follow the store. */
export const REFRESH_MS = 10000;

/** Key of the chosen values in the local storage of the browser. */
export const CHARTS_KEY = "daikin_heat_pump_control.charts";

/** Return the chosen values (`<bus>.<key>`); broken entries give none. */
export function loadSelection(storage: Storage = localStorage): string[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(CHARTS_KEY) ?? "{}");
    const selected = (parsed as { selected?: unknown } | null)?.selected;
    return Array.isArray(selected)
      ? selected.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function saveSelection(selected: string[]): void {
  try {
    localStorage.setItem(CHARTS_KEY, JSON.stringify({ selected }));
  } catch {
    // Storage full or blocked.
  }
}

/**
 * Tab "Charts" of the debugger: the values of the data store to choose from
 * (of all buses) and their history charts, drawn by Home Assistant, for the
 * time span of the page.
 */
export class DaikinDebuggerCharts extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  /** State of the data store. */
  @property({ attribute: false }) store?: StoreState;
  /** Time span of the page. */
  @property({ attribute: false }) range?: TimeRange;

  @state() private selected = loadSelection();
  @state() private missing?: string[];
  @state() private error?: string;
  @state() private history?: HistoryData;
  @state() private answer?: SeriesAnswer;
  /** The decoded register of the register area; none without. */
  @state() private register?: DecodedRegister;
  /** The time line of the register apart from the other time lines. */
  @state() private registerHistory?: HistoryData;
  /** The register area is shown. */
  @state() private registerOpen = loadRegisterSettings().open;
  private readonly observed = new WeakSet<ShadowRoot>();

  private request = 0;
  private asked?: string;
  private askedAt = 0;
  private readonly stateSubscribers = new Set<(value: unknown) => void>();

  private get language(): string {
    return bundleLanguage(this.hass?.locale?.language ?? this.hass?.language);
  }

  private t(key: string): string {
    return localize(this.language, `charts.${key}`);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.missing === undefined) {
      void loadHaCharts().then((missing) => {
        this.missing = missing;
      });
    }
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has("hass"))
      this.toggleAttribute("dark", this.hass?.themes?.darkMode ?? false);
  }

  protected override updated(changed: PropertyValues): void {
    if (changed.has("register")) this.rebuild();
    this.refreshIfNeeded();
    this.markRegister();
  }

  /** Entity ID of the decoded register in the charts. */
  private get registerEntity(): string | undefined {
    return this.register ? chartEntityId(this.register.value) : undefined;
  }

  /** Frame the chart of the register now and whenever Home Assistant redraws. */
  private markRegister(): void {
    const entity = this.registerEntity;
    if (!entity) return;
    for (const charts of this.shadowRoot?.querySelectorAll(
      ".main state-history-charts",
    ) ?? []) {
      frameRegister(charts, entity);
      const root = charts.shadowRoot;
      if (root && !this.observed.has(root)) {
        this.observed.add(root);
        new MutationObserver(() => {
          const current = this.registerEntity;
          if (current) frameRegister(charts, current);
        }).observe(root, { childList: true, subtree: true });
      }
    }
  }

  /** Chosen values that the store has, in list order. */
  private get chosen(): StoreValue[] {
    return this.shownValues.filter((value) => this.selected.includes(value.id));
  }

  private get shownValues(): StoreValue[] {
    return this.store?.values ?? [];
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

  /**
   * Ask again when the values or the time span changed, and every 10 s while
   * the time span follows the store.
   */
  private refreshIfNeeded(): void {
    if (!this.hass || !this.store || !this.range) return;
    const ids = this.chosen.map((value) => value.id);
    const asked = JSON.stringify([
      ids,
      this.spanRequest(),
      this.range.following,
    ]);
    const due = this.range.following && Date.now() - this.askedAt >= REFRESH_MS;
    if (asked === this.asked && !due) return;
    this.asked = asked;
    this.askedAt = Date.now();
    void this.refresh(ids);
  }

  private texts(): ValueTexts {
    const localizeKey = (key: string): string =>
      (key && this.hass?.localize?.(key)) || "";
    return {
      label: (value) =>
        value.bus === "register"
          ? `◆ ${value.key}`
          : `${localizeKey(value.name) || ownValueName(this.language, value.key) || value.key} (${value.bus.toUpperCase()})`,
      state: (value, state) => {
        if (value.kind === "binary")
          return (
            localizeKey(
              `component.binary_sensor.entity_component._.state.${state}`,
            ) || state
          );
        const key = value.name.endsWith(".name")
          ? `${value.name.slice(0, -".name".length)}.state.${state}`
          : "";
        return localizeKey(key) || state;
      },
      unknown: localizeKey("state.default.unknown") || this.t("unknown"),
    };
  }

  private async refresh(ids: string[]): Promise<void> {
    if (!this.hass) return;
    if (ids.length === 0) {
      this.answer = undefined;
      this.rebuild();
      return;
    }
    const request = ++this.request;
    try {
      const answer = await this.hass.callWS<SeriesAnswer>({
        type: `${DOMAIN}/debug/series/get`,
        ids,
        ...this.spanRequest(),
        points: Math.max(200, Math.min(2000, Math.round(this.clientWidth))),
      });
      if (request !== this.request) return;
      this.answer = answer;
      this.error = undefined;
      this.rebuild();
    } catch (err) {
      if (request === this.request)
        this.error = (err as { code?: string })?.code ?? "error";
    }
  }

  /** Draw the chosen values with the decoded register first. */
  private rebuild(): void {
    const values = [
      ...(this.register ? [this.register.value] : []),
      ...(this.answer ? this.chosen : []),
    ];
    const series = { ...(this.answer?.series ?? {}) };
    if (this.register) series[this.register.value.id] = this.register.points;
    const history = values.length
      ? buildHistory(values, series, this.texts())
      : undefined;
    const entity = this.registerEntity;
    const arranged =
      history && entity ? arrangeRegister(history, entity) : { main: history };
    this.history = arranged.main;
    this.registerHistory = arranged.register;
    const states = this.chartStates;
    for (const subscriber of this.stateSubscribers) subscriber(states);
  }

  private choose(selected: string[]): void {
    this.selected = selected;
    saveSelection(selected);
  }

  /** The states of the charts, with the values of the history added. */
  private get chartStates(): Record<string, HassEntity | undefined> {
    return {
      ...(this.hass?.states ?? {}),
      ...(this.history ? historyStates(this.history) : {}),
      ...(this.registerHistory ? historyStates(this.registerHistory) : {}),
    };
  }

  /**
   * Answer the charts' requests for the states (`statesContext` of Home
   * Assistant) with the values of the history, which are no entities.
   */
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

  private renderCharts() {
    if (this.missing === undefined)
      return html`<p class="note">${this.t("loading")}</p>`;
    if (this.missing.length > 0)
      return html`<p class="note">
        ${this.t("unavailable")} (${this.missing.join(", ")})
      </p>`;
    if (this.error) return html`<p class="note">${this.t("error")}</p>`;
    if (!this.history && !this.registerHistory)
      return html`<p class="note">${this.t("choose")}</p>`;
    const span = this.answer ?? this.range;
    const charts = (history: HistoryData) =>
      html`<state-history-charts
        .hass=${this.hass}
        .historyData=${history}
        .startTime=${new Date(span?.start ?? Date.now())}
        .endTime=${new Date(span?.end ?? Date.now())}
        .clickForMoreInfo=${false}
        sync-charts
        @hass-more-info=${(event: Event) => {
          // the values of the log are no entities: no more-info dialog
          event.stopPropagation();
        }}
      ></state-history-charts>`;
    return html`<div
      class="charts"
      @context-request=${(event: Event) => this.onContextRequest(event)}
    >
      ${
        this.registerHistory
          ? html`<div class="register-chart">
              ${charts(this.registerHistory)}
            </div>`
          : nothing
      }
      ${this.history ? html`<div class="main">${charts(this.history)}</div>` : nothing}
    </div>`;
  }

  protected override render() {
    if (!this.store) return html`<p class="note">${this.t("loading")}</p>`;
    if (this.store.values.length === 0)
      return html`<p class="note">${this.t("empty")}</p>`;
    return html`<daikin-value-picker
        .hass=${this.hass}
        .store=${this.store}
        .selected=${this.selected}
        .register=${this.register?.value.key}
        .extra=${html`<button
          type="button"
          class="register-toggle"
          aria-pressed=${this.registerOpen ? "true" : "false"}
          @click=${() => {
            this.registerOpen = !this.registerOpen;
          }}
        >
          <span>${this.t("registers")}</span>
          <span class="arrow">${this.registerOpen ? "▴" : "▾"}</span>
        </button>`}
        .below=${html`<daikin-register-area
          .hass=${this.hass}
          .store=${this.store}
          .range=${this.range}
          ?open=${this.registerOpen}
          @register-changed=${(
            event: CustomEvent<DecodedRegister | undefined>,
          ) => {
            this.register = event.detail;
          }}
        ></daikin-register-area>`}
        @selected-changed=${(event: CustomEvent<{ selected: string[] }>) =>
          this.choose(event.detail.selected)}
        @register-removed=${() =>
          this.shadowRoot
            ?.querySelector<DaikinRegisterArea>("daikin-register-area")
            ?.clear()}
      ></daikin-value-picker>
      ${this.renderCharts()}`;
  }

  static override styles = [
    PICKER_STYLES,
    css`
      :host {
        --daikin-register-color: #a67c00;
      }
      :host([dark]) {
        --daikin-register-color: #ffd166;
      }
      /* the time line of the register apart: framed like its line chart */
      .register-chart {
        outline: 2px solid var(--daikin-register-color);
        outline-offset: 2px;
        background: rgba(166, 124, 0, 0.06);
        margin-bottom: 12px;
      }
      state-history-charts {
        display: block;
        margin-top: 8px;
      }
    `,
  ];
}
