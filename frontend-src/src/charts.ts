import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";

import { bundleLanguage, localize } from "./localize";
import {
  VALUE_GROUPS,
  valueGroup,
  type StoreState,
  type StoreValue,
  type SupportedValue,
  type TimeRange,
  type ValueGroup,
} from "./store";
import type { HassEntity, HomeAssistant } from "./types";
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
  /** The open value list. */
  @state() private openGroup?: ValueGroup;
  /** Filter text of each value list. */
  @state() private filters: Partial<Record<ValueGroup, string>> = {};
  @state() private missing?: string[];
  @state() private error?: string;
  @state() private history?: HistoryData;
  @state() private answer?: SeriesAnswer;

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
    document.addEventListener("pointerdown", this.onPointerDown, true);
    if (this.missing === undefined) {
      void loadHaCharts().then((missing) => {
        this.missing = missing;
      });
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener("pointerdown", this.onPointerDown, true);
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has("hass"))
      this.toggleAttribute("dark", this.hass?.themes?.darkMode ?? false);
  }

  protected override updated(changed: PropertyValues): void {
    if (changed.has("openGroup") && this.openGroup)
      this.shadowRoot
        ?.querySelector<HTMLInputElement>(".panel .filter")
        ?.focus();
    this.refreshIfNeeded();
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
        `${localizeKey(value.name) || value.key} (${value.bus.toUpperCase()})`,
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
      this.history = undefined;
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

  private rebuild(): void {
    if (!this.answer) return;
    this.history = buildHistory(this.chosen, this.answer.series, this.texts());
    const states = this.chartStates;
    for (const subscriber of this.stateSubscribers) subscriber(states);
  }

  private choose(selected: string[]): void {
    this.selected = selected;
    saveSelection(selected);
  }

  private toggleGroup(group: ValueGroup): void {
    this.openGroup = this.openGroup === group ? undefined : group;
  }

  /** Close the open list on a click outside of it. */
  private readonly onPointerDown = (event: Event): void => {
    if (!this.openGroup) return;
    const combo = this.shadowRoot?.querySelector(`.combo.${this.openGroup}`);
    if (combo && !event.composedPath().includes(combo))
      this.openGroup = undefined;
  };

  /** The states of the charts, with the values of the history added. */
  private get chartStates(): Record<string, HassEntity | undefined> {
    return {
      ...(this.hass?.states ?? {}),
      ...(this.history ? historyStates(this.history) : {}),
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

  /** Name of a value without its bus. */
  private valueName(value: { name: string; key: string }): string {
    return (value.name && this.hass?.localize?.(value.name)) || value.key;
  }

  private renderValues() {
    const texts = this.texts();
    const collator = new Intl.Collator(this.language);
    // in the lists: CAN before UART, by name; the bus is the title
    const items = this.shownValues
      .map((value) => ({ value, label: this.valueName(value) }))
      .sort(
        (a, b) =>
          a.value.bus.localeCompare(b.value.bus) ||
          collator.compare(a.label, b.label),
      );
    const chosen = this.selected.flatMap((id) => {
      const value = this.shownValues.find((item) => item.id === id);
      return value ? [{ value, label: texts.label(value) }] : [];
    });
    const missing = (this.store?.supported ?? []).map((value) => ({
      value,
      label: this.valueName(value),
    }));
    return html`<div class="row combos">
        ${VALUE_GROUPS.map((group) =>
          this.renderCombo(
            group,
            items.filter((item) => valueGroup(item.value) === group),
            missing.filter((item) => valueGroup(item.value) === group),
          ),
        )}
      </div>
      <div class="row chosen">
        ${chosen.map(
          ({ value, label }) =>
            html`<span class="chip" title=${value.id}>
              ${label}
              <button
                type="button"
                class="remove"
                aria-label=${this.t("remove")}
                @click=${() =>
                  this.choose(this.selected.filter((id) => id !== value.id))}
              >
                ×
              </button>
            </span>`,
        )}
        <button
          type="button"
          class="none"
          ?disabled=${chosen.length === 0}
          @click=${() => this.choose([])}
        >
          ${this.t("none")}
        </button>
        <span class="muted">
          ${this.t("count")
            .replace("{chosen}", String(chosen.length))
            .replace("{count}", String(items.length))}
        </span>
      </div>`;
  }

  /** A value list that opens below its button, with its own filter. */
  private renderCombo(
    group: ValueGroup,
    items: { value: StoreValue; label: string }[],
    missing: { value: SupportedValue; label: string }[] = [],
  ) {
    const open = this.openGroup === group && items.length + missing.length > 0;
    const count = items.filter((item) =>
      this.selected.includes(item.value.id),
    ).length;
    const filter = (this.filters[group] ?? "").trim().toLowerCase();
    // values with data and greyed ones without, by bus and name
    const collator = new Intl.Collator(this.language);
    const shown = [
      ...items.map((item) => ({ ...item, data: true })),
      ...missing.map((item) => ({ ...item, data: false })),
    ]
      .filter(
        ({ value, label }) =>
          !filter ||
          label.toLowerCase().includes(filter) ||
          value.id.toLowerCase().includes(filter),
      )
      .sort(
        (a, b) =>
          a.value.bus.localeCompare(b.value.bus) ||
          collator.compare(a.label, b.label),
      );
    return html`<div
      class="combo ${group}"
      @keydown=${(event: KeyboardEvent) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          this.openGroup = undefined;
        }
      }}
    >
      <button
        type="button"
        class="combo-button"
        aria-haspopup="listbox"
        aria-expanded=${open ? "true" : "false"}
        ?disabled=${items.length + missing.length === 0}
        @click=${() => this.toggleGroup(group)}
      >
        <span>${this.t(`group_${group}`)}</span>
        <span class="muted">${count}/${items.length}</span>
        <span class="arrow">${open ? "▴" : "▾"}</span>
      </button>
      ${
        open
          ? html`<div class="panel">
              <input
                class="filter"
                type="search"
                .value=${this.filters[group] ?? ""}
                placeholder=${this.t("filter")}
                @input=${(event: Event) => {
                  this.filters = {
                    ...this.filters,
                    [group]: (event.target as HTMLInputElement).value,
                  };
                }}
              />
              <div class="list" role="listbox" aria-multiselectable="true">
                ${
                  shown.length > 0
                    ? shown.map(
                        ({ value, label, data }, index) =>
                          html`${
                            shown[index - 1]?.value.bus !== value.bus
                              ? html`<div class="bus-title">
                                  ${value.bus.toUpperCase()}
                                </div>`
                              : nothing
                          }${
                            data
                              ? this.renderValue(value as StoreValue, label)
                              : this.renderMissing(
                                  value as SupportedValue,
                                  label,
                                )
                          }`,
                      )
                    : html`<span class="muted">${this.t("no_match")}</span>`
                }
              </div>
            </div>`
          : nothing
      }
    </div>`;
  }

  private renderValue(value: StoreValue, label: string) {
    return html`<label class="value" title=${value.id}>
      <input
        type="checkbox"
        .checked=${this.selected.includes(value.id)}
        @change=${(event: Event) => {
          const checked = (event.target as HTMLInputElement).checked;
          const others = this.selected.filter((id) => id !== value.id);
          this.choose(checked ? [...others, value.id] : others);
        }}
      />
      ${label}
    </label>`;
  }

  /** A value the device offers without data: greyed, not selectable. */
  private renderMissing(value: SupportedValue, label: string) {
    return html`<label class="value missing">
      <input type="checkbox" disabled />
      ${label}
      <span class="reason"
        >(${this.t(value.disabled ? "entity_disabled" : "no_data")})</span
      >
    </label>`;
  }

  private renderCharts() {
    if (this.missing === undefined)
      return html`<p class="note">${this.t("loading")}</p>`;
    if (this.missing.length > 0)
      return html`<p class="note">
        ${this.t("unavailable")} (${this.missing.join(", ")})
      </p>`;
    if (this.error) return html`<p class="note">${this.t("error")}</p>`;
    const answer = this.answer;
    if (!this.history || !answer || this.chosen.length === 0)
      return html`<p class="note">${this.t("choose")}</p>`;
    return html`<div
      class="charts"
      @context-request=${(event: Event) => this.onContextRequest(event)}
    >
      <state-history-charts
        .hass=${this.hass}
        .historyData=${this.history}
        .startTime=${new Date(answer.start)}
        .endTime=${new Date(answer.end)}
        .clickForMoreInfo=${false}
        sync-charts
        @hass-more-info=${(event: Event) => {
          // the values of the log are no entities: no more-info dialog
          event.stopPropagation();
        }}
      ></state-history-charts>
    </div>`;
  }

  protected override render() {
    if (!this.store) return html`<p class="note">${this.t("loading")}</p>`;
    if (this.store.values.length === 0)
      return html`<p class="note">${this.t("empty")}</p>`;
    return html`${this.renderValues()} ${this.renderCharts()}`;
  }

  static override styles = css`
    :host {
      display: block;
    }
    button {
      font: inherit;
      padding: 4px 12px;
      border-radius: 18px;
      border: 1px solid var(--divider-color);
      background: none;
      color: var(--primary-color);
      cursor: pointer;
    }
    button:disabled {
      color: var(--disabled-text-color, #9e9e9e);
      cursor: default;
      opacity: 0.6;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
      margin-bottom: 8px;
    }
    .filter {
      font: inherit;
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid var(--divider-color);
      background: var(--card-background-color);
      color: var(--primary-text-color);
    }
    .combo {
      position: relative;
    }
    .combo-button {
      display: flex;
      align-items: center;
      gap: 8px;
      font: inherit;
      padding: 4px 10px;
      border: 1px solid var(--divider-color);
      border-radius: 6px;
      color: var(--primary-text-color);
    }
    .combo-button[aria-expanded="true"] {
      border-color: var(--primary-color);
    }
    .panel {
      position: absolute;
      z-index: 5;
      top: calc(100% + 4px);
      left: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
      width: min(360px, 90vw);
      padding: 8px;
      border: 1px solid var(--divider-color);
      border-radius: 6px;
      background: var(--card-background-color, #fff);
      box-shadow: var(--ha-card-box-shadow, 0 2px 8px rgba(0, 0, 0, 0.25));
    }
    .list {
      display: flex;
      flex-direction: column;
      gap: 2px;
      max-height: 320px;
      overflow: auto;
    }
    .list > * {
      flex-shrink: 0;
    }
    /* centred title between two lines, in the colour of the buttons of the
       dashboard (light and dark layout) */
    .bus-title {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 6px;
      font-size: 1.05em;
      font-weight: 600;
      letter-spacing: 0.05em;
      color: #a67c00;
    }
    :host([dark]) .bus-title {
      color: #ffd166;
    }
    .bus-title::before,
    .bus-title::after {
      content: "";
      flex: 1;
      border-top: 1px solid var(--divider-color);
    }
    .bus-title:first-child {
      margin-top: 0;
    }
    .chosen {
      min-height: 28px;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 0 2px 0 10px;
      border-radius: 14px;
      background: var(--secondary-background-color, #eee);
      white-space: nowrap;
    }
    .remove {
      padding: 0 6px;
      font-size: 1.1em;
      color: var(--secondary-text-color);
    }
    .value {
      display: flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .value.missing {
      cursor: default;
      color: var(--disabled-text-color, #9e9e9e);
    }
    .value .reason {
      margin-left: auto;
      padding-left: 8px;
    }
    .note,
    .muted {
      color: var(--secondary-text-color);
    }
    state-history-charts {
      display: block;
      margin-top: 8px;
    }
  `;
}
