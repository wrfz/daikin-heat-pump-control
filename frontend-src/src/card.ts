import { LitElement, css, html } from "lit";
import { property, state } from "lit/decorators.js";

import { validateAppearance } from "./appearance";
import type { CardConfig, HomeAssistant } from "./types";
import { VISIBLE_HEIGHT } from "./view";

export const CARD_TYPE = "daikin-heat-pump-card";
export const EDITOR_TYPE = "daikin-heat-pump-card-editor";

/** Card `custom:daikin-heat-pump-card` for own dashboards. */
export class DaikinHeatPumpCard extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @state() private config?: CardConfig;
  /** In a dashboard view of type panel the card fills the page. */
  @state() private inPanelView = false;

  override connectedCallback(): void {
    super.connectedCallback();
    this.inPanelView = isInPanelView(this);
  }

  setConfig(config: CardConfig): void {
    validateAppearance(config as unknown as Record<string, unknown>);
    this.config = config;
  }

  static getConfigElement(): HTMLElement {
    return document.createElement(EDITOR_TYPE);
  }

  static getStubConfig(): Record<string, unknown> {
    return {};
  }

  getCardSize(): number {
    return 12;
  }

  getGridOptions(): Record<string, unknown> {
    return { columns: "full", min_columns: 6, rows: "auto" };
  }

  protected override render() {
    return html`<ha-card>
      <daikin-heat-pump-view
        ?fit=${this.inPanelView}
        .hass=${this.hass}
        .appearance=${this.config ?? {}}
      ></daikin-heat-pump-view>
    </ha-card>`;
  }

  static override styles = css`
    :host {
      --daikin-view-height: calc${VISIBLE_HEIGHT};
    }
    ha-card {
      overflow: hidden;
    }
  `;
}

/** Return true if the element is (through shadow roots) inside a panel view. */
export function isInPanelView(element: Element): boolean {
  let node: Element | null = element;
  while (node) {
    if (node.tagName.toLowerCase() === "hui-panel-view") return true;
    node =
      node.parentElement ??
      ((node.getRootNode() as ShadowRoot | Document) instanceof ShadowRoot
        ? (node.getRootNode() as ShadowRoot).host
        : null);
  }
  return false;
}
