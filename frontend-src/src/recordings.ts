import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";

import { bundleLanguage, localize } from "./localize";
import type { HomeAssistant, UnsubscribeFunc } from "./types";
import { DOMAIN } from "./view";

/** Maximum durations of the selection, in minutes. */
export const RECORDING_MINUTES = [1, 10, 30, 60, 120, 300, 720, 1440] as const;
export type RecordingMinutes = (typeof RECORDING_MINUTES)[number];

/** Goals that end a recording early once reached. */
export const GOALS = ["hot_water", "heating", "defrost"] as const;
export type Goal = (typeof GOALS)[number];

/** State of a goal of a recording. */
export type GoalState = "open" | "running" | "done" | "not_needed";

/** The chosen goals of a recording; the others are missing. */
export interface RecordingGoals {
  hot_water?: GoalState;
  heating?: GoalState;
  heating_minutes?: number;
  defrost?: GoalState;
  outdoor?: number | null;
  complete: boolean;
}

/** A duration of the selection: `10 min`, `2 h`. */
export function formatMinutes(minutes: number): string {
  return minutes < 60 ? `${minutes} min` : `${minutes / 60} h`;
}

/** What a recording contains: heating time, hot water and defrost runs. */
export interface RecordingContents {
  heating_minutes: number;
  hot_water: number;
  hot_water_minutes: number;
  defrost: number;
  defrost_minutes: number;
}

/** A time span in minutes: `35 min`, `2 h 10 min`. */
export function formatSpan(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** A finished recording (WebSocket `debug/recordings/subscribe`). */
export interface RecordingItem {
  id: string;
  started: string;
  ends: string;
  minutes: number;
  buses: string[];
  lines: number;
  ended: string | null;
  reason:
    | "done"
    | "complete"
    | "stopped"
    | "restart"
    | "interrupted"
    | "saved"
    | "disk_full"
    | null;
  size: number | null;
  goals_wanted?: Goal[];
  /** Recordings made before the goals could be chosen: all three. */
  until_complete?: boolean;
  goals?: RecordingGoals;
  contents?: RecordingContents | null;
  /** False when this instance was not the master all the time. */
  master?: boolean;
}

/** The running recording and the list of the finished ones. */
export interface RecordingState {
  active: {
    id: string;
    started: string;
    ends: string;
    minutes: number;
    goals_wanted?: Goal[];
    goals?: RecordingGoals | null;
    contents?: RecordingContents | null;
    master?: boolean;
    lines: number;
    survey: { progress: number; total: number } | null;
    /** Extra UART registers asked once a minute, or why there are none. */
    extra?: {
      registers: string[];
      interval_s?: number;
      skipped?: string;
    } | null;
  } | null;
  recordings: RecordingItem[];
  /** Space on the disk of the recordings; recording needs `min_free`. */
  disk?: {
    free: number;
    total: number;
    recordings: number;
    min_free: number;
  } | null;
}

/** Key of the section settings in the local storage of the browser. */
export const RECORDINGS_KEY = "daikin_heat_pump_control.recordings";

interface SectionSettings {
  open: boolean;
  minutes: RecordingMinutes;
  goals: Goal[];
}

/** Return the stored section settings; broken entries get the default. */
export function loadSection(storage: Storage = localStorage): SectionSettings {
  let stored: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(storage.getItem(RECORDINGS_KEY) ?? "{}");
    if (parsed && typeof parsed === "object") {
      stored = parsed as Record<string, unknown>;
    }
  } catch {
    // Unreadable: the defaults apply.
  }
  const goals = Array.isArray(stored.goals)
    ? GOALS.filter((goal) => (stored.goals as unknown[]).includes(goal))
    : [...GOALS];
  return {
    open: stored.open === true,
    minutes: RECORDING_MINUTES.includes(stored.minutes as RecordingMinutes)
      ? (stored.minutes as RecordingMinutes)
      : 1440,
    goals,
  };
}

function saveSection(settings: SectionSettings): void {
  try {
    localStorage.setItem(RECORDINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or blocked.
  }
}

const pad = (value: number): string => String(value).padStart(2, "0");

/** A point in time in the format of the language, two-digit, with seconds. */
export function formatDateTime(iso: string, language: string): string {
  const date = new Date(iso);
  return (
    date.toLocaleDateString(language, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }) +
    " " +
    date.toLocaleTimeString(language, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
  );
}

/** A duration in ms as `HH:MM:SS`. */
export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return (
    `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:` +
    `${pad(seconds % 60)}`
  );
}

/** A size in bytes as kB, MB or GB. */
export function formatSize(bytes: number | null): string {
  if (bytes === null) return "–";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} kB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

/**
 * The recordings: a button that opens the section and shows a running
 * recording, inside start/stop, duration and the list with the running one on top.
 */
export class DaikinDebuggerRecordings extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  /** Id of the recording loaded into the data store of the debugger. */
  @property({ attribute: false }) loaded?: string;

  @state() private open = loadSection().open;
  @state() private minutes: RecordingMinutes = loadSection().minutes;
  @state() private goals: Goal[] = loadSection().goals;
  @state() private recordings?: RecordingState;
  @state() private now = Date.now();
  @state() private error?: string;

  private unsubscribe?: Promise<UnsubscribeFunc | undefined>;
  private timer?: ReturnType<typeof setInterval>;

  private get language(): string {
    return bundleLanguage(this.hass?.locale?.language ?? this.hass?.language);
  }

  private t(key: string): string {
    return localize(this.language, `debugger.recording_${key}`);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.subscribe();
    this.timer = setInterval(() => {
      if (this.recordings?.active) this.now = Date.now();
    }, 1000);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.timer);
    void this.unsubscribe?.then((unsubscribe) => unsubscribe?.());
    this.unsubscribe = undefined;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("hass")) this.subscribe();
  }

  private subscribe(): void {
    if (this.unsubscribe || !this.hass || !this.isConnected) return;
    this.unsubscribe = this.hass.connection
      .subscribeMessage<RecordingState>(
        (recordings) => {
          const finished = !!this.recordings?.active && !recordings.active;
          this.recordings = recordings;
          this.now = Date.now();
          if (finished) {
            // The recording may have stored a new survey.
            this.dispatchEvent(new CustomEvent("recording-finished"));
          }
        },
        { type: `${DOMAIN}/debug/recordings/subscribe` },
      )
      .catch(() => undefined);
  }

  private saveSection(): void {
    saveSection({ open: this.open, minutes: this.minutes, goals: this.goals });
  }

  private toggleOpen(): void {
    this.open = !this.open;
    this.saveSection();
  }

  private async call(message: Record<string, unknown>): Promise<void> {
    if (!this.hass) return;
    this.error = undefined;
    try {
      await this.hass.callWS({ ...message });
    } catch (error) {
      const code = (error as { code?: string }).code ?? "failed";
      this.error = this.t(`error_${code}`);
    }
  }

  private async start(): Promise<void> {
    await this.call({
      type: `${DOMAIN}/debug/recording/start`,
      minutes: this.minutes,
      goals: this.goals,
    });
  }

  private async stop(): Promise<void> {
    await this.call({ type: `${DOMAIN}/debug/recording/stop` });
  }

  /** Yes/no of the master column; `–` for recordings made before it. */
  private master(master: boolean | undefined): string {
    if (master === undefined) return "–";
    return localize(this.language, master ? "debugger.yes" : "debugger.no");
  }

  private async download(item: RecordingItem): Promise<void> {
    if (!this.hass) return;
    this.error = undefined;
    try {
      const signed = await this.hass.callWS<{ path: string }>({
        type: "auth/sign_path",
        path: `/api/${DOMAIN}/recordings/${item.id}`,
      });
      const link = document.createElement("a");
      link.href = signed.path;
      link.download = `daikin-recording-${item.id}.json.gz`;
      link.click();
    } catch {
      this.error = this.t("error_failed");
    }
  }

  /** Load a recording into the data store of the debugger (log and charts). */
  private async load(item: RecordingItem): Promise<void> {
    if (!this.hass) return;
    this.error = undefined;
    try {
      await this.hass.callWS({
        type: `${DOMAIN}/debug/store/load`,
        recording_id: item.id,
      });
    } catch {
      this.error = this.t("load_error");
    }
  }

  private async delete(item: RecordingItem): Promise<void> {
    if (
      !window.confirm(
        this.t("delete_confirm").replace("{start}", this.time(item.started)),
      )
    ) {
      return;
    }
    await this.call({
      type: `${DOMAIN}/debug/recording/delete`,
      recording_id: item.id,
    });
  }

  private time(iso: string): string {
    return formatDateTime(iso, this.language);
  }

  private get elapsed(): string {
    const active = this.recordings?.active;
    return active ? formatElapsed(this.now - Date.parse(active.started)) : "";
  }

  /** The running recording as the first row of the list. */
  private renderActive(active: NonNullable<RecordingState["active"]>) {
    return html`<tr class="active">
      <td>${this.time(active.started)}</td>
      <td>${this.elapsed}</td>
      <td>${active.lines.toLocaleString(this.language)}</td>
      <td>–</td>
      <td class="state">
        ${this.t("running").replace("{end}", this.time(active.ends))}
        ${
          active.survey
            ? html`<br />${this.t("survey")
                  .replace("{progress}", String(active.survey.progress))
                  .replace("{total}", String(active.survey.total))}`
            : nothing
        }
        ${
          active.extra?.registers.length
            ? html`<br />${this.t("extra").replace(
                  "{count}",
                  String(active.extra.registers.length),
                )}`
            : nothing
        }
      </td>
      <td class="contents">
        ${
          active.goals
            ? this.renderGoals(active.goals)
            : this.contents(active.contents)
        }
      </td>
      <td class="master">${this.master(active.master)}</td>
      <td class="actions">
        <button type="button" class="stop" @click=${this.stop}>
          ${this.t("stop")}
        </button>
      </td>
    </tr>`;
  }

  /** Checklist of the chosen goals of a recording. */
  private renderGoals(goals: RecordingGoals) {
    const mark = (state: GoalState): string =>
      state === "done"
        ? "✔"
        : state === "not_needed"
          ? "–"
          : state === "running"
            ? "●"
            : "◻";
    const item = (state: GoalState, text: string) =>
      html`<li class="goal ${state}">${mark(state)} ${text}</li>`;
    const heating =
      goals.heating === "done"
        ? this.t("goal_heating")
        : this.t("goal_heating_progress").replace(
            "{minutes}",
            String(goals.heating_minutes ?? 0),
          );
    return html`<ul class="goals">
      ${goals.hot_water ? item(goals.hot_water, this.t("goal_hot_water")) : nothing}
      ${goals.heating ? item(goals.heating, heating) : nothing}
      ${
        goals.defrost
          ? item(
              goals.defrost,
              goals.defrost === "not_needed"
                ? this.t("goal_defrost_not_needed")
                : this.t("goal_defrost"),
            )
          : nothing
      }
      ${
        goals.complete
          ? html`<li class="goal done">${this.t("goal_complete")}</li>`
          : nothing
      }
    </ul>`;
  }

  private contents(contents: RecordingContents | null | undefined): string {
    if (!contents) return "–";
    const fill = (key: string, count: number, minutes: number): string =>
      this.t(key)
        .replace("{count}", String(count))
        .replace("{duration}", formatSpan(minutes));
    return [
      fill("contents_heating", 0, contents.heating_minutes),
      fill(
        "contents_hot_water",
        contents.hot_water,
        contents.hot_water_minutes,
      ),
      fill("contents_defrost", contents.defrost, contents.defrost_minutes),
    ].join(" · ");
  }

  private reason(item: RecordingItem): string {
    const reason = item.reason ?? "done";
    const withGoals =
      (item.goals_wanted?.length ?? 0) > 0 || item.until_complete === true;
    return this.t(
      reason === "done" && withGoals && item.goals?.complete !== true
        ? "reason_done_incomplete"
        : `reason_${reason}`,
    );
  }

  private renderList() {
    const state = this.recordings;
    const items = state?.recordings ?? [];
    const active = state?.active;
    return html`<div class="list-title">
        ${this.t("list").replace(
          "{count}",
          String(items.length + (active ? 1 : 0)),
        )}
      </div>
      ${
        items.length === 0 && !active
          ? html`<p class="empty">${this.t("empty")}</p>`
          : html`<table>
              <thead>
                <tr>
                  <th>${this.t("col_start")}</th>
                  <th>${this.t("col_duration")}</th>
                  <th>${this.t("col_lines")}</th>
                  <th>${this.t("col_size")}</th>
                  <th>${this.t("col_end")}</th>
                  <th>${this.t("col_contents")}</th>
                  <th title=${this.t("not_master")}>${this.t("col_master")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${active ? this.renderActive(active) : nothing}
                ${items.map(
                  (item) =>
                    html`<tr class=${item.id === this.loaded ? "loaded" : ""}>
                      <td>${this.time(item.started)}</td>
                      <td>
                        ${
                          item.ended
                            ? formatElapsed(
                                Date.parse(item.ended) -
                                  Date.parse(item.started),
                              )
                            : "–"
                        }
                      </td>
                      <td>${item.lines.toLocaleString(this.language)}</td>
                      <td>${formatSize(item.size)}</td>
                      <td>${this.reason(item)}</td>
                      <td class="contents">${this.contents(item.contents)}</td>
                      <td class="master">${this.master(item.master)}</td>
                      <td class="actions">
                        <button
                          type="button"
                          class="load"
                          title=${this.t("load_title")}
                          ?disabled=${item.id === this.loaded}
                          @click=${() => this.load(item)}
                        >
                          ${
                            item.id === this.loaded
                              ? this.t("loaded")
                              : this.t("load")
                          }
                        </button>
                        <button
                          type="button"
                          class="download"
                          @click=${() => this.download(item)}
                        >
                          ${this.t("download")}
                        </button>
                        <button
                          type="button"
                          class="delete"
                          @click=${() => this.delete(item)}
                        >
                          ${this.t("delete")}
                        </button>
                      </td>
                    </tr>`,
                )}
              </tbody>
            </table>`
      }`;
  }

  /** True while the disk has less free space than a recording needs. */
  private get diskFull(): boolean {
    const disk = this.recordings?.disk;
    return !!disk && disk.free < disk.min_free;
  }

  private renderDisk() {
    const disk = this.recordings?.disk;
    if (!disk) return nothing;
    return html`<p class="disk">
        ${this.t("disk")
          .replace("{free}", formatSize(disk.free))
          .replace("{total}", formatSize(disk.total))
          .replace("{recordings}", formatSize(disk.recordings))}
      </p>
      ${
        this.diskFull
          ? html`<p class="warning disk-full">
              ${this.t("disk_full").replace("{min}", formatSize(disk.min_free))}
            </p>`
          : nothing
      }`;
  }

  protected override render() {
    const active = this.recordings?.active;
    return html`
      <button
        type="button"
        class="section ${active ? "running" : ""}"
        @click=${this.toggleOpen}
      >
        ${this.open ? "▾" : "▸"} ${this.t("title")}
        ${active ? html` · ● ${this.elapsed}` : nothing}
      </button>
      ${
        this.open
          ? html`<fieldset>
              <legend>${this.t("title")}</legend>
              <div class="row">
                <label>
                  ${this.t("duration")}
                  <select
                    class="minutes"
                    ?disabled=${!!active}
                    @change=${(event: Event) => {
                      const value = (event.target as HTMLSelectElement).value;
                      this.minutes = Number(value) as RecordingMinutes;
                      this.saveSection();
                    }}
                  >
                    ${RECORDING_MINUTES.map(
                      (minutes) =>
                        html`<option
                          value=${minutes}
                          ?selected=${minutes === this.minutes}
                        >
                          ${formatMinutes(minutes)}
                        </option>`,
                    )}
                  </select>
                </label>
                <span class="goal-choice">
                  ${this.t("goals")}
                  ${GOALS.map(
                    (goal) =>
                      html`<label>
                        <input
                          type="checkbox"
                          class="goal-${goal}"
                          ?disabled=${!!active}
                          .checked=${this.goals.includes(goal)}
                          @change=${(event: Event) => {
                            const checked = (event.target as HTMLInputElement)
                              .checked;
                            this.goals = GOALS.filter((item) =>
                              item === goal
                                ? checked
                                : this.goals.includes(item),
                            );
                            this.saveSection();
                          }}
                        />
                        ${this.t(`goal_${goal}`)}
                      </label>`,
                  )}
                </span>
                <button
                  type="button"
                  class="start"
                  ?disabled=${!!active || this.diskFull}
                  @click=${this.start}
                >
                  ${this.t("start")}
                </button>
              </div>
              ${this.error ? html`<p class="warning error">${this.error}</p>` : nothing}
              ${this.renderDisk()} ${this.renderList()}
            </fieldset>`
          : nothing
      }
    `;
  }

  static override styles = css`
    :host {
      display: block;
      padding: 0 16px 8px;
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
    button.section.running,
    tr.active td.state {
      color: var(--error-color);
    }
    button:disabled {
      color: var(--disabled-text-color, #9e9e9e);
      border-color: var(--disabled-text-color, #9e9e9e);
      opacity: 0.6;
      cursor: default;
    }
    button.stop {
      border-color: var(--error-color);
      color: var(--error-color);
    }
    fieldset {
      margin: 8px 0 0;
      padding: 8px 12px 12px;
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      background: var(--card-background-color);
    }
    legend {
      padding: 0 4px;
      color: var(--secondary-text-color);
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
    }
    .goal-choice {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
    }
    label {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    p {
      margin: 8px 0 0;
    }
    .empty,
    .list-title,
    .disk {
      color: var(--secondary-text-color);
      font-size: 13px;
    }
    .disk {
      margin: 12px 0 0;
    }
    .disk-full {
      margin: 4px 0 0;
      font-size: 13px;
    }
    .list-title {
      margin-top: 12px;
    }
    .warning {
      color: var(--error-color);
    }
    table {
      width: 100%;
      margin-top: 4px;
      border-collapse: collapse;
      font-size: 13px;
    }
    th,
    td {
      padding: 4px 8px 4px 0;
      text-align: left;
      border-bottom: 1px solid var(--divider-color);
      white-space: nowrap;
    }
    ul.goals {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      font-size: 13px;
    }
    .goal.done {
      color: var(--success-color, #2e7d32);
    }
    .goal.running {
      color: var(--warning-color, #e08000);
    }
    .goal.not_needed,
    .goal.open {
      color: var(--secondary-text-color);
    }
    td.actions {
      display: flex;
      gap: 8px;
    }
    tr.loaded td {
      background: rgba(3, 169, 244, 0.08);
    }
  `;
}
