// Value lists of the debugger: the values of the data store in four combos
// (dashboard, measurements, settings, equipment), each with its own filter,
// greyed values without data, the chosen ones as chips below. Used by the
// charts and the registers tab; it renders into the tab (no own shadow root),
// so that the styles of the tab (PICKER_STYLES) apply.

import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";

import { bundleLanguage, localize, ownValueName } from "./localize";
import {
  VALUE_GROUPS,
  valueGroup,
  type StoreState,
  type StoreValue,
  type SupportedValue,
  type ValueGroup,
} from "./store";
import type { HomeAssistant } from "./types";

/** Event with the new choice of values (ids). */
export const SELECTED_CHANGED = "selected-changed";
/** Event: the chip of the register was removed, or the whole choice. */
export const REGISTER_REMOVED = "register-removed";

export class DaikinValuePicker extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) store?: StoreState;
  /** Ids of the chosen values, in the order of choice. */
  @property({ attribute: false }) selected: string[] = [];
  /** Shown right of the combos (the register button of the charts). */
  @property({ attribute: false }) extra?: unknown;
  /** Shown below the combos (the register area of the charts). */
  @property({ attribute: false }) below?: unknown;
  /** Label of the decoded register, the first chip; none without. */
  @property({ attribute: false }) register?: string;

  /** The open value list. */
  @state() private openGroup?: ValueGroup;
  /** Filter text of each value list. */
  @state() private filters: Partial<Record<ValueGroup, string>> = {};

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  private get language(): string {
    return bundleLanguage(this.hass?.locale?.language ?? this.hass?.language);
  }

  private t(key: string): string {
    return localize(this.language, `charts.${key}`);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener("pointerdown", this.onPointerDown, true);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener("pointerdown", this.onPointerDown, true);
  }

  protected override updated(changed: PropertyValues): void {
    if (changed.has("openGroup") && this.openGroup)
      this.querySelector<HTMLInputElement>(".panel .filter")?.focus();
  }

  private get shownValues(): StoreValue[] {
    return this.store?.values ?? [];
  }

  private choose(selected: string[]): void {
    this.selected = selected;
    this.dispatchEvent(
      new CustomEvent(SELECTED_CHANGED, { detail: { selected } }),
    );
  }

  private toggleGroup(group: ValueGroup): void {
    this.openGroup = this.openGroup === group ? undefined : group;
  }

  /** Close the open list on a click outside of it. */
  private readonly onPointerDown = (event: Event): void => {
    if (!this.openGroup) return;
    const combo = this.querySelector(`.combo.${this.openGroup}`);
    if (combo && !event.composedPath().includes(combo))
      this.openGroup = undefined;
  };

  /** Label of a chosen value: its name and bus. */
  private label(value: StoreValue): string {
    return `${this.valueName(value)} (${value.bus.toUpperCase()})`;
  }

  /** Name of a value without its bus. */
  private valueName(value: { name: string; key: string }): string {
    return (
      (value.name && this.hass?.localize?.(value.name)) ||
      ownValueName(this.language, value.key) ||
      value.key
    );
  }

  protected override render() {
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
      return value ? [{ value, label: this.label(value) }] : [];
    });
    const missing = (this.store?.supported ?? []).map((value) => ({
      value,
      label: this.valueName(value),
    }));
    return html`<div class="row combos">
        ${VALUE_GROUPS.map((group) => {
          const inGroup = items.filter(
            (item) => valueGroup(item.value) === group,
          );
          const missingInGroup = missing.filter(
            (item) => valueGroup(item.value) === group,
          );
          // logs without the state of the integration: no empty group
          return group === "integration" &&
            inGroup.length + missingInGroup.length === 0
            ? nothing
            : this.renderCombo(group, inGroup, missingInGroup);
        })}
        ${this.extra ?? nothing}
      </div>
      ${this.below ?? nothing}
      <div class="row chosen">
        ${
          this.register
            ? html`<span class="chip register-chip">
                ◆ ${this.register}
                <button
                  type="button"
                  class="remove"
                  aria-label=${this.t("remove")}
                  @click=${() =>
                    this.dispatchEvent(new CustomEvent(REGISTER_REMOVED))}
                >
                  ×
                </button>
              </span>`
            : nothing
        }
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
          ?disabled=${chosen.length === 0 && !this.register}
          @click=${() => {
            this.choose([]);
            if (this.register)
              this.dispatchEvent(new CustomEvent(REGISTER_REMOVED));
          }}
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
}

/** Styles of the value lists, for the tabs that hold them. */
export const PICKER_STYLES = css`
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
  .combo-button,
  .register-toggle {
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
  /* the chips of the chosen values: some air to the lists above and the charts below */
  .chosen {
    min-height: 28px;
    margin: 26px 0 16px;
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
  .chip.register-chip {
    outline: 2px solid var(--daikin-register-color, #a67c00);
    outline-offset: -2px;
  }
  .register-toggle[aria-pressed="true"] {
    border-color: var(--primary-color);
    background: var(--secondary-background-color, #e8e8e8);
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
`;

if (!customElements.get("daikin-value-picker"))
  customElements.define("daikin-value-picker", DaikinValuePicker);
