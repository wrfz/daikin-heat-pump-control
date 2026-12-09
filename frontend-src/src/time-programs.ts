// The time programs of the RoCon controller in the panel: a week per program
// and a dialog that writes the three cycles of a day or of several days.

import { LitElement, css, html, nothing } from "lit";
import { property, query, state } from "lit/decorators.js";

import { bundleLanguage, localize } from "./localize";
import type { HomeAssistant } from "./types";
import { DOMAIN } from "./view";
import { VisibleSubscription } from "./visible";

/** A cycle: start and end in quarter hours (96 is 24:00), null when empty. */
export type Cycle = [number, number] | null;

export interface TimeProgramsState {
  master: boolean;
  available: boolean;
  /** Clock of the controller minus the clock of Home Assistant. */
  offset_minutes: number | null;
  /** Time of the controller when the state was sent. */
  now: string;
  programs: Record<
    string,
    { present: boolean | null; days: (Cycle[] | null)[] }
  >;
}

export const PROGRAM_KEYS = [
  "heating_1",
  "heating_2",
  "hot_water_1",
  "hot_water_2",
  "circulation",
] as const;

export const DAY_KEYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

export const BLOCK_KEYS = ["mon_fri", "sat_sun", "mon_sun"] as const;

/** Key of the chosen program in the browser storage. */
export const PROGRAM_KEY = "daikin-heat-pump-time-program";

/** A bar shows its times from this length on (quarter hours); shorter ones in the tooltip. */
const LABEL_QUARTERS = 12;

/** The clock of the controller is shown when it differs more than this (min). */
const CLOCK_HINT_MINUTES = 5;

/** "HH:MM" of quarter hours since midnight. */
export function formatQuarters(quarters: number): string {
  const hours = Math.floor(quarters / 4);
  const minutes = (quarters % 4) * 15;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** "HH:MM" of minutes since midnight. */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Every time of the 15 minute grid, 00:00 to 24:00. */
export const TIMES: readonly string[] = Array.from({ length: 97 }, (_, q) =>
  formatQuarters(q),
);

/** Minutes since midnight and weekday (0 Monday) of an ISO time, as written. */
export function clockOf(iso: string): { minute: number; day: number } {
  const match = /T(\d{2}):(\d{2})/.exec(iso);
  const date = new Date(iso.slice(0, 10) + "T00:00:00Z");
  const day = (date.getUTCDay() + 6) % 7;
  const minute = match ? Number(match[1]) * 60 + Number(match[2]) : 0;
  return { minute, day };
}

interface Editing {
  day: number;
  cycles: { start: string; end: string }[];
  days: string;
  saving: boolean;
  error?: string;
}

export class DaikinTimePrograms extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;

  @state() private programs?: TimeProgramsState;
  @state() private selected: string = localStorage.getItem(PROGRAM_KEY) ?? "";
  @state() private editing?: Editing;
  /** Wall clock (ms) when the state came: the controller time runs on. */
  @state() private receivedAt = Date.now();
  @state() private tick = 0;

  @query("dialog") private dialog?: HTMLDialogElement;

  // The data, and which program is shown: it is read first.
  private readonly subscription = new VisibleSubscription(
    () =>
      this.hass?.connection.subscribeMessage<TimeProgramsState>(
        (message) => {
          this.programs = message;
          this.receivedAt = Date.now();
        },
        {
          type: `${DOMAIN}/time_programs/subscribe`,
          program: this.program ?? null,
        },
      ),
    () => (this.hass && this.isConnected ? (this.program ?? "") : undefined),
  );
  private timer?: ReturnType<typeof setInterval>;

  private get language(): string {
    return bundleLanguage(this.hass?.locale?.language ?? this.hass?.language);
  }

  private t(key: string): string {
    return localize(this.language, `programs.${key}`);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.subscription.update();
    this.timer = setInterval(() => (this.tick += 1), 30_000);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.timer);
    this.subscription.stop();
  }

  protected override willUpdate(): void {
    // opens it again only when the shown program changed
    this.subscription.update();
  }

  /** The programs the controller has (or may have: not read yet). */
  private get shown(): string[] {
    const programs = this.programs?.programs ?? {};
    return PROGRAM_KEYS.filter((key) => programs[key]?.present !== false);
  }

  private get program(): string | undefined {
    const shown = this.shown;
    return shown.includes(this.selected) ? this.selected : shown[0];
  }

  /** Time of the controller now: minutes since midnight and weekday. */
  private get now(): { minute: number; day: number } | undefined {
    if (!this.programs) return undefined;
    const base = clockOf(this.programs.now);
    const passed = Math.floor((Date.now() - this.receivedAt) / 60_000);
    const minute = base.minute + passed;
    return {
      minute: minute % 1440,
      day: (base.day + Math.floor(minute / 1440)) % 7,
    };
  }

  private choose(key: string): void {
    this.selected = key;
    localStorage.setItem(PROGRAM_KEY, key);
  }

  protected override render() {
    const state = this.programs;
    if (!state) return html`<p class="note">${this.t("loading")}</p>`;
    const shown = this.shown;
    if (shown.length === 0) return html`<p class="note">${this.t("none")}</p>`;
    const key = this.program ?? shown[0] ?? "";
    const days = state.programs[key]?.days ?? [];
    const now = this.now;
    const offset = state.offset_minutes;
    void this.tick;
    return html`
      <div class="chips" role="tablist">
        ${shown.map(
          (program) =>
            html`<button
              type="button"
              role="tab"
              class="chip ${program === key ? "on" : ""}"
              aria-selected=${program === key}
              @click=${() => this.choose(program)}
            >
              ${this.t(program)}
            </button>`,
        )}
      </div>
      ${
        !state.master || !state.available
          ? html`<p class="note warning">
              ${this.t(state.available ? "not_master" : "unavailable")}
            </p>`
          : nothing
      }
      ${
        offset !== null && now && Math.abs(offset) > CLOCK_HINT_MINUTES
          ? html`<p class="note clock">
              ${this.t("clock").replace(
                "{time}",
                `${this.t(`short_${DAY_KEYS[now.day] ?? "monday"}`)} ${formatMinutes(now.minute)}`,
              )}
            </p>`
          : nothing
      }
      <div class="week">
        <div class="scale">
          <span></span>
          <div class="hours">
            ${[0, 6, 12, 18, 24].map(
              (hour) =>
                html`<span style="left:${(hour / 24) * 100}%">${hour}</span>`,
            )}
          </div>
        </div>
        ${DAY_KEYS.map((day, index) =>
          this.renderDay(day, index, days[index] ?? null, now),
        )}
      </div>
      ${this.renderDialog(key)}
    `;
  }

  private renderDay(
    day: string,
    index: number,
    cycles: Cycle[] | null,
    now: { minute: number; day: number } | undefined,
  ) {
    const today = now?.day === index;
    const editable = !!this.programs?.master && !!this.programs.available;
    return html`<button
      type="button"
      class="day ${today ? "today" : ""}"
      ?disabled=${!editable || cycles === null}
      @click=${() => this.edit(index, cycles)}
    >
      <span class="name">${this.t(`short_${day}`)}</span>
      <span class="track">
        ${
          cycles === null
            ? html`<span class="reading">${this.t("reading")}</span>`
            : cycles.map((cycle) =>
                cycle
                  ? html`<span
                      class="bar"
                      style="left:${(cycle[0] / 96) * 100}%;width:${((cycle[1] - cycle[0]) / 96) * 100}%"
                      title="${formatQuarters(cycle[0])}–${formatQuarters(cycle[1])}"
                      >${
                        cycle[1] - cycle[0] >= LABEL_QUARTERS
                          ? `${formatQuarters(cycle[0])}–${formatQuarters(cycle[1])}`
                          : nothing
                      }</span
                    >`
                  : nothing,
              )
        }
        ${
          today && now
            ? html`<span
                  class="now"
                  style="left:${(now.minute / 1440) * 100}%"
                  title=${this.t("now")}
                ></span
                ><span
                  class="now-label ${now.minute > 1200 ? "left" : ""}"
                  style="left:${(now.minute / 1440) * 100}%"
                  >${formatMinutes(now.minute)}</span
                >`
            : nothing
        }
      </span>
    </button>`;
  }

  private renderDialog(program: string) {
    const editing = this.editing;
    const day = (editing && DAY_KEYS[editing.day]) || "monday";
    return html`<dialog @close=${() => (this.editing = undefined)}>
      ${
        editing
          ? html`
              <h2>${this.t(program)} · ${this.t(day)}</h2>
              ${editing.cycles.map(
                (cycle, index) =>
                  html`<div class="cycle">
                    <span
                      >${this.t("cycle").replace("{n}", String(index + 1))}</span
                    >
                    ${this.timeSelect(cycle.start, (value) => this.setTime(index, "start", value))}
                    <span>–</span>
                    ${this.timeSelect(cycle.end, (value) => this.setTime(index, "end", value))}
                  </div>`,
              )}
              <label class="apply">
                ${this.t("apply_to")}
                <select
                  class="days"
                  @change=${(event: Event) => {
                    if (this.editing)
                      this.editing = {
                        ...this.editing,
                        days: (event.target as HTMLSelectElement).value,
                      };
                  }}
                >
                  ${[day, ...BLOCK_KEYS].map(
                    (option) =>
                      html`<option
                        value=${option}
                        ?selected=${option === editing.days}
                      >
                        ${this.t(option)}
                      </option>`,
                  )}
                </select>
              </label>
              <p class="note">${this.t("writes")}</p>
              ${editing.error ? html`<p class="error">${editing.error}</p>` : nothing}
              <div class="buttons">
                <button type="button" @click=${() => this.dialog?.close()}>
                  ${this.t("cancel")}
                </button>
                <button
                  type="button"
                  class="primary"
                  ?disabled=${editing.saving}
                  @click=${() => void this.save(program)}
                >
                  ${this.t("save")}
                </button>
              </div>
            `
          : nothing
      }
    </dialog>`;
  }

  private timeSelect(value: string, changed: (value: string) => void) {
    return html`<select
      class="time"
      @change=${(event: Event) =>
        changed((event.target as HTMLSelectElement).value)}
    >
      <option value="" ?selected=${value === ""}>--:--</option>
      ${TIMES.map(
        (time) =>
          html`<option value=${time} ?selected=${time === value}>
            ${time}
          </option>`,
      )}
    </select>`;
  }

  private setTime(index: number, part: "start" | "end", value: string): void {
    if (!this.editing) return;
    const cycles = this.editing.cycles.map((cycle, i) =>
      i === index ? { ...cycle, [part]: value } : cycle,
    );
    this.editing = { ...this.editing, cycles, error: undefined };
  }

  private async edit(day: number, cycles: Cycle[] | null): Promise<void> {
    if (!cycles) return;
    this.editing = {
      day,
      days: DAY_KEYS[day] ?? "monday",
      saving: false,
      cycles: cycles.map((cycle) => ({
        start: cycle ? formatQuarters(cycle[0]) : "",
        end: cycle ? formatQuarters(cycle[1]) : "",
      })),
    };
    await this.updateComplete;
    this.dialog?.showModal();
  }

  private async save(program: string): Promise<void> {
    const editing = this.editing;
    if (!editing || !this.hass) return;
    const cycles = editing.cycles.map((cycle) =>
      cycle.start && cycle.end ? [cycle.start, cycle.end] : null,
    );
    if (editing.cycles.some((cycle) => !cycle.start !== !cycle.end)) {
      this.editing = { ...editing, error: this.t("incomplete") };
      return;
    }
    this.editing = { ...editing, saving: true, error: undefined };
    try {
      await this.hass.callWS({
        type: `${DOMAIN}/time_programs/set`,
        program,
        days: editing.days,
        cycles,
      });
      this.dialog?.close();
    } catch (err) {
      const text = await this.errorText(err);
      if (this.editing)
        this.editing = { ...this.editing, saving: false, error: text };
    }
  }

  /** The translated text of an error of the integration, else a general one. */
  private async errorText(err: unknown): Promise<string> {
    const error = err as
      | {
          message?: string;
          translation_key?: string;
          translation_placeholders?: Record<string, string>;
        }
      | undefined;
    const key = error?.translation_key;
    if (key && this.hass?.loadBackendTranslation && this.hass.localize) {
      try {
        await this.hass.loadBackendTranslation("exceptions", DOMAIN);
        const text = this.hass.localize(
          `component.${DOMAIN}.exceptions.${key}.message`,
          error.translation_placeholders ?? {},
        );
        if (text) return text;
      } catch {
        // the general text below
      }
    }
    return error?.message || this.t("error");
  }

  static override styles = css`
    :host {
      display: block;
      max-width: 960px;
      margin: 0 auto;
      color: var(--primary-text-color);
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }
    button {
      font: inherit;
      color: inherit;
    }
    .chip {
      padding: 6px 14px;
      border-radius: 18px;
      border: 1px solid var(--divider-color);
      background: none;
      cursor: pointer;
    }
    .chip.on {
      background: var(--primary-color);
      border-color: var(--primary-color);
      color: var(--text-primary-color);
    }
    .note {
      color: var(--secondary-text-color);
      margin: 0 0 12px;
    }
    .warning,
    .error {
      color: var(--error-color);
    }
    .week {
      display: grid;
      gap: 6px;
    }
    .scale,
    .day {
      display: grid;
      grid-template-columns: 3em 1fr;
      align-items: center;
      gap: 8px;
    }
    .hours {
      position: relative;
      height: 1.2em;
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    .hours span {
      position: absolute;
      transform: translateX(-50%);
    }
    .hours span:first-child {
      transform: none;
    }
    .hours span:last-child {
      transform: translateX(-100%);
    }
    .day {
      padding: 0;
      border: none;
      background: none;
      text-align: left;
      cursor: pointer;
    }
    .day:disabled {
      cursor: default;
    }
    .name {
      font-weight: 500;
    }
    .today .name {
      color: var(--primary-color);
    }
    .track {
      position: relative;
      display: block;
      height: 32px;
      border-radius: 0;
      background: var(--secondary-background-color, rgba(127, 127, 127, 0.15));
      overflow: hidden;
    }
    .day:not(:disabled):hover .track {
      outline: 1px solid var(--primary-color);
    }
    .bar {
      position: absolute;
      top: 4px;
      bottom: 4px;
      background: var(--primary-color);
      color: var(--text-primary-color);
      font-size: 11px;
      line-height: 24px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      padding: 0 4px;
      box-sizing: border-box;
      /* adjacent cycles stay apart */
      border-left: 1px solid var(--secondary-background-color, #282828);
    }
    .now {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 2px;
      background: var(--error-color, #db4437);
    }
    .now-label {
      position: absolute;
      top: 0;
      margin-left: 3px;
      padding: 0 2px;
      font-size: 10px;
      line-height: 12px;
      color: var(--text-primary-color, #fff);
      background: var(--error-color, #db4437);
    }
    .now-label.left {
      transform: translateX(-100%);
      margin-left: -1px;
    }
    .reading {
      position: absolute;
      left: 8px;
      line-height: 32px;
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    dialog {
      width: min(440px, calc(100vw - 32px));
      border: none;
      border-radius: var(--ha-dialog-border-radius, 24px);
      background: var(--card-background-color, var(--primary-background-color));
      color: var(--primary-text-color);
      padding: 24px;
    }
    dialog::backdrop {
      background: rgba(0, 0, 0, 0.4);
    }
    h2 {
      margin: 0 0 16px;
      font-size: 20px;
      font-weight: 400;
    }
    .cycle {
      display: grid;
      grid-template-columns: 5em auto auto auto;
      align-items: center;
      justify-content: start;
      gap: 8px;
      margin-bottom: 8px;
    }
    select {
      font: inherit;
      padding: 4px;
    }
    .apply {
      display: flex;
      gap: 8px;
      align-items: center;
      margin: 16px 0 8px;
    }
    .buttons {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    .buttons button {
      padding: 8px 16px;
      border-radius: 18px;
      border: 1px solid var(--divider-color);
      background: none;
      color: var(--primary-color);
      cursor: pointer;
    }
    .buttons button.primary {
      background: var(--primary-color);
      color: var(--text-primary-color);
      border-color: var(--primary-color);
    }
  `;
}
