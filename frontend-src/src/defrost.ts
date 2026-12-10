// The defrosts of the heat pump in the panel: the periods, the defrosts per
// day of the last 30 days and the last defrosts with their conditions.

import { LitElement, css, html, nothing, svg } from "lit";
import { property, state } from "lit/decorators.js";

import { bundleLanguage, localize } from "./localize";
import type { HomeAssistant, UnsubscribeFunc } from "./types";
import { DOMAIN } from "./view";

export const PERIOD_KEYS = [
  "today",
  "month",
  "days_30",
  "season",
  "total",
] as const;

/** A finished defrost as the integration logs it. */
export interface DefrostEvent {
  start: string;
  seconds: number | null;
  outdoor: number | null;
  return_temperature: number | null;
  optimized: boolean | null;
}

/** Answer of `defrosts/subscribe`. */
export interface DefrostState {
  periods: Record<
    (typeof PERIOD_KEYS)[number],
    { count: number; seconds: number }
  >;
  season_start: string;
  days: { date: string; count: number; seconds: number }[];
  events: DefrostEvent[];
  running: string | null;
}

/** A duration in seconds: `4:05 min`, `1 h 12 min`. */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return "–";
  const total = Math.round(seconds);
  if (total < 3600) {
    const minutes = Math.floor(total / 60);
    return `${minutes}:${String(total % 60).padStart(2, "0")} min`;
  }
  const hours = Math.floor(total / 3600);
  return `${hours} h ${Math.round((total % 3600) / 60)} min`;
}

/** A temperature with one decimal in the format of the language. */
function formatTemperature(value: number | null, language: string): string {
  if (value === null) return "–";
  return `${new Intl.NumberFormat(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)} °C`;
}

// Size of the chart of the days (SVG units).
const CHART_WIDTH = 600;
const CHART_HEIGHT = 160;
const CHART_BOTTOM = 18;
const CHART_TOP = 14;

export class DaikinDefrost extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;

  @state() private data?: DefrostState;
  @state() private unavailable = false;

  private unsubscribe?: Promise<UnsubscribeFunc | undefined>;

  private get language(): string {
    return bundleLanguage(this.hass?.locale?.language ?? this.hass?.language);
  }

  private t(key: string): string {
    return localize(this.language, `defrost.${key}`);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.subscribe();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    void this.unsubscribe?.then((unsubscribe) => unsubscribe?.());
    this.unsubscribe = undefined;
  }

  protected override willUpdate(): void {
    this.subscribe();
  }

  private subscribe(): void {
    if (this.unsubscribe || !this.hass || !this.isConnected) return;
    this.unsubscribe = this.hass.connection
      .subscribeMessage<DefrostState>(
        (data) => {
          this.data = data;
          this.unavailable = false;
        },
        { type: `${DOMAIN}/defrosts/subscribe` },
      )
      .catch(() => {
        this.unavailable = true;
        return undefined;
      });
  }

  private date(iso: string, options: Intl.DateTimeFormatOptions): string {
    return new Date(iso).toLocaleString(this.language, options);
  }

  private renderPeriods(data: DefrostState) {
    const seasonStart = this.date(`${data.season_start}T12:00:00`, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    return html`<h3>${this.t("title_periods")}</h3>
      <table class="periods">
        <thead>
          <tr>
            <th>${this.t("col_period")}</th>
            <th class="number">${this.t("col_count")}</th>
            <th class="number">${this.t("col_time")}</th>
            <th class="number">${this.t("col_average")}</th>
          </tr>
        </thead>
        <tbody>
          ${PERIOD_KEYS.map((key) => {
            const { count, seconds } = data.periods[key];
            return html`<tr class="period-${key}">
              <td>
                ${this.t(`period_${key}`).replace("{start}", seasonStart)}
              </td>
              <td class="number">${count.toLocaleString(this.language)}</td>
              <td class="number">${formatDuration(seconds)}</td>
              <td class="number">
                ${count > 0 ? formatDuration(seconds / count) : "–"}
              </td>
            </tr>`;
          })}
        </tbody>
      </table>`;
  }

  private renderDays(data: DefrostState) {
    const days = data.days;
    const most = Math.max(1, ...days.map((day) => day.count));
    const step = CHART_WIDTH / Math.max(1, days.length);
    const height = CHART_HEIGHT - CHART_BOTTOM - CHART_TOP;
    return html`<h3>${this.t("title_days")}</h3>
      <svg
        class="days"
        viewBox="0 0 ${CHART_WIDTH} ${CHART_HEIGHT}"
        role="img"
        aria-label=${this.t("title_days")}
      >
        <line
          x1="0"
          x2=${CHART_WIDTH}
          y1=${CHART_HEIGHT - CHART_BOTTOM}
          y2=${CHART_HEIGHT - CHART_BOTTOM}
          class="axis"
        ></line>
        ${days.map((day, index) => {
          const bar = (day.count / most) * height;
          const x = index * step + step * 0.15;
          const y = CHART_HEIGHT - CHART_BOTTOM - bar;
          const date = new Date(`${day.date}T12:00:00`);
          const label = date.toLocaleDateString(this.language, {
            day: "2-digit",
            month: "2-digit",
          });
          return svg`<g class="day">
            <title>${label}: ${day.count} · ${formatDuration(day.seconds)}</title>
            <rect x=${x} y=${y} width=${step * 0.7} height=${bar} class="bar"></rect>
            ${
              day.count > 0
                ? svg`<text x=${x + step * 0.35} y=${y - 3} class="count">${day.count}</text>`
                : nothing
            }
            ${
              index % 5 === days.length % 5 || index === days.length - 1
                ? svg`<text x=${x + step * 0.35} y=${CHART_HEIGHT - 4} class="date">${date.getDate()}.</text>`
                : nothing
            }
          </g>`;
        })}
      </svg>`;
  }

  private renderEvents(data: DefrostState) {
    const yesNo = (value: boolean | null): string =>
      value === null ? "–" : this.t(value ? "yes" : "no");
    return html`<h3>${this.t("title_events")}</h3>
      ${
        data.events.length === 0
          ? html`<p class="note empty">${this.t("empty")}</p>`
          : html`<table class="events">
              <thead>
                <tr>
                  <th>${this.t("col_start")}</th>
                  <th class="number">${this.t("col_duration")}</th>
                  <th class="number">${this.t("col_outdoor")}</th>
                  <th class="number">${this.t("col_return")}</th>
                  <th>${this.t("col_optimized")}</th>
                </tr>
              </thead>
              <tbody>
                ${data.events.map(
                  (event) =>
                    html`<tr>
                      <td>
                        ${this.date(event.start, {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td class="number">${formatDuration(event.seconds)}</td>
                      <td class="number">
                        ${formatTemperature(event.outdoor, this.language)}
                      </td>
                      <td class="number">
                        ${formatTemperature(event.return_temperature, this.language)}
                      </td>
                      <td>${yesNo(event.optimized)}</td>
                    </tr>`,
                )}
              </tbody>
            </table>`
      }`;
  }

  protected override render() {
    if (this.unavailable)
      return html`<p class="note unavailable">${this.t("unavailable")}</p>`;
    const data = this.data;
    if (!data) return nothing;
    return html`
      ${
        data.running
          ? html`<p class="running">
              ${this.t("running").replace(
                "{time}",
                this.date(data.running, { hour: "2-digit", minute: "2-digit" }),
              )}
            </p>`
          : nothing
      }
      <div class="card">${this.renderPeriods(data)}</div>
      <div class="card">${this.renderDays(data)}</div>
      <div class="card">${this.renderEvents(data)}</div>
    `;
  }

  static override styles = css`
    :host {
      display: block;
      max-width: 960px;
      margin: 0 auto;
      color: var(--primary-text-color);
    }
    .card {
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 12px;
      padding: 12px 16px;
      margin-bottom: 16px;
    }
    h3 {
      margin: 0 0 8px;
      font-size: 16px;
      font-weight: 500;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      text-align: left;
      padding: 6px 8px;
      border-bottom: 1px solid var(--divider-color);
    }
    th {
      color: var(--secondary-text-color);
      font-weight: 500;
    }
    tr:last-child td {
      border-bottom: none;
    }
    .number {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .note {
      color: var(--secondary-text-color);
    }
    .running {
      color: var(--primary-color);
      font-weight: 500;
    }
    .days {
      display: block;
      width: 100%;
      height: auto;
    }
    .axis {
      stroke: var(--divider-color);
    }
    .bar {
      fill: var(--primary-color);
      opacity: 0.8;
    }
    .count,
    .date {
      font-size: 11px;
      text-anchor: middle;
      fill: var(--secondary-text-color);
    }
  `;
}
