import { LitElement, css, html, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";

import { layoutFile } from "./appearance";
import { bundleLanguage, localize } from "./localize";
import { Schema } from "./schema";
import { VisibleSubscription } from "./visible";
import { updateNotice, updateNoticeStyles } from "./update";
import { PinchZoom } from "./zoom";
import type {
  Appearance,
  DashboardData,
  HomeAssistant,
  MasterStatus,
  UnsubscribeFunc,
} from "./types";

export const DOMAIN = "daikin_heat_pump_control";

const layouts = new Map<string, Promise<string>>();

/** URL of a file next to this module, with the version of the module. */
export function assetUrl(
  file: string,
  moduleUrl: string = import.meta.url,
): string {
  const url = new URL(file, moduleUrl);
  url.search = new URL(moduleUrl).search;
  return url.href;
}

/** Load a layout once per page. */
export function loadLayout(file: string): Promise<string> {
  let layout = layouts.get(file);
  if (!layout) {
    layout = fetch(assetUrl(file)).then((response) => {
      if (!response.ok) throw new Error(`${file}: ${response.status}`);
      return response.text();
    });
    layout.catch(() => layouts.delete(file));
    layouts.set(file, layout);
  }
  return layout;
}

const REFRESH_DELAY = 500;

/**
 * Height of the screen below the header of Home Assistant, without the edges
 * the app draws under (status bar, navigation bar). Panel and card size the
 * schematic by it (`--daikin-view-height`).
 */
export const VISIBLE_HEIGHT = css`(
  100dvh - var(--header-height, 56px) -
    var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) -
    var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))
)`;

/** The flap of the bypass valve in the layouts. */
const BYPASS_FLAP = "bpv-flap";

const px = (value: number | undefined): string =>
  value === undefined ? "–" : `${Math.round(value * 10) / 10} px`;

/** Pixels of a CSS length such as `env(safe-area-inset-bottom, 0px)`. */
function cssLength(host: HTMLElement, length: string): number | undefined {
  const probe = document.createElement("div");
  probe.style.cssText = `position:absolute;visibility:hidden;height:${length}`;
  (host.shadowRoot ?? host).appendChild(probe);
  const height = probe.getBoundingClientRect().height;
  probe.remove();
  return Number.isFinite(height) ? height : undefined;
}

/**
 * Sizes that tell why a view is cut off on a device: the screen, the visible
 * area, the edges Home Assistant and the browser report, and the view.
 */
export function measureSizes(host: HTMLElement): [string, string][] {
  const style = getComputedStyle(host);
  const schema = host.shadowRoot?.querySelector(".schema");
  const svg = schema?.querySelector("svg");
  return [
    ["screen", `${screen.width} × ${screen.height}, dpr ${devicePixelRatio}`],
    ["window", `${innerWidth} × ${innerHeight}`],
    ["visual viewport", px(window.visualViewport?.height)],
    ["100dvh", px(cssLength(host, "100dvh"))],
    ["header", style.getPropertyValue("--header-height").trim() || "–"],
    [
      "safe top (HA)",
      style.getPropertyValue("--safe-area-inset-top").trim() || "–",
    ],
    [
      "safe bottom (HA)",
      style.getPropertyValue("--safe-area-inset-bottom").trim() || "–",
    ],
    ["safe top (env)", px(cssLength(host, "env(safe-area-inset-top, 0px)"))],
    [
      "safe bottom (env)",
      px(cssLength(host, "env(safe-area-inset-bottom, 0px)")),
    ],
    ["view height", px(cssLength(host, "var(--daikin-view-height, 0px)"))],
    ["schema top", px(schema?.getBoundingClientRect().top)],
    ["schema height", px(schema?.getBoundingClientRect().height)],
    ["drawing height", px(svg?.getBoundingClientRect().height)],
    ["app", navigator.userAgent.match(/Home ?Assistant\S*/i)?.[0] ?? "browser"],
  ];
}

/** The schematic shared by the card and the panel. */
/** Error of a WebSocket call, as Home Assistant sends it. */
interface ServiceError {
  message?: string;
  translation_domain?: string;
  translation_key?: string;
  translation_placeholders?: Record<string, string>;
}

type Localize = (key: string, values?: Record<string, string>) => string;

export class DaikinHeatPumpView extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) appearance: Appearance = {};

  @state() private data?: DashboardData;
  @state() private error?: string;
  @state() private source?: { file: string; text: string };
  @state() private master?: MasterStatus;
  @state() private claimError = false;
  @state() private zoomed = false;
  /** Sizes of the screen and the view, shown after a double tap on the bypass valve. */
  @state() private sizes?: [string, string][];

  private schema?: Schema;
  private schemaKey?: string;
  private unsubscribe?: Promise<UnsubscribeFunc | undefined>;
  private unsubscribeMaster?: Promise<UnsubscribeFunc | undefined>;
  private refreshTimer?: ReturnType<typeof setTimeout>;
  // Tells the integration that a dashboard is shown: its values go first.
  private readonly shown = new VisibleSubscription(
    () =>
      this.hass?.connection.subscribeMessage<unknown>(() => undefined, {
        type: `${DOMAIN}/dashboard/subscribe`,
      }),
    () => (this.hass && this.isConnected ? "dashboard" : undefined),
  );
  private loading?: string;
  private zoom?: PinchZoom;
  private width = window.innerWidth;
  // A new width (turned, window resized) resets the zoom; a new height alone
  // does not: phones change it while their address bar shows or hides.
  private readonly onResize = (): void => {
    if (window.innerWidth === this.width) return;
    this.width = window.innerWidth;
    this.zoom?.reset();
  };

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hass) this.subscribe();
    this.shown.update();
    window.addEventListener("resize", this.onResize);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("resize", this.onResize);
    this.shown.stop();
    clearTimeout(this.refreshTimer);
    void this.unsubscribe?.then((unsubscribe) => unsubscribe?.());
    this.unsubscribe = undefined;
    void this.unsubscribeMaster?.then((unsubscribe) => unsubscribe?.());
    this.unsubscribeMaster = undefined;
  }

  private get language(): string {
    return bundleLanguage(this.hass?.locale?.language ?? this.hass?.language);
  }

  private get file(): string {
    return layoutFile(
      this.appearance.layout,
      this.hass?.themes?.darkMode ?? false,
    );
  }

  private subscribe(): void {
    if (this.unsubscribe || !this.hass) return;
    void this.fetchData();
    this.unsubscribe = this.hass.connection
      .subscribeEvents(() => {
        clearTimeout(this.refreshTimer);
        this.refreshTimer = setTimeout(
          () => void this.fetchData(),
          REFRESH_DELAY,
        );
      }, "entity_registry_updated")
      .catch(() => undefined);
    this.unsubscribeMaster = this.hass.connection
      .subscribeMessage<MasterStatus>(
        (status) => {
          this.master = status;
        },
        { type: `${DOMAIN}/master/subscribe` },
      )
      .catch(() => undefined);
  }

  /** Another instance controls the bridges; this one only shows the values. */
  private get listening(): boolean {
    return (
      this.master !== undefined &&
      this.master.master === false &&
      this.master.clients > 1
    );
  }

  private async claim(): Promise<void> {
    if (!this.hass) return;
    try {
      await this.hass.callWS({ type: `${DOMAIN}/master/claim` });
      this.claimError = false;
    } catch {
      this.claimError = true;
    }
  }

  /** Ask the integration for the entities of the values. */
  async fetchData(): Promise<void> {
    if (!this.hass) return;
    try {
      this.data = await this.hass.callWS<DashboardData>({
        type: `${DOMAIN}/entities`,
      });
      this.error = undefined;
    } catch (err) {
      const code = (err as { code?: string } | undefined)?.code;
      this.error =
        code === "not_loaded" ? "state.not_loaded" : "state.load_error";
    }
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("hass") && this.hass && this.isConnected) this.subscribe();
    if (changed.has("hass")) this.shown.update();
    const file = this.file;
    if (this.source?.file !== file && this.loading !== file) {
      this.loading = file;
      loadLayout(file).then(
        (text) => {
          if (this.loading === file) this.source = { file, text };
        },
        () => {
          if (this.loading === file) this.error = "state.load_error";
        },
      );
    }
  }

  protected override render() {
    if (this.error) {
      return html`<div class="message">
        ${localize(this.language, this.error)}
      </div>`;
    }
    const t = (key: string): string => localize(this.language, key);
    // The master button and the sizes sit on the schematic, below the notice.
    return html`${updateNotice(this.language, this.data?.frontend)}
      <div class="frame">
        ${
          this.listening && this.hass?.user?.is_admin
            ? html`<div class="master">
                ${
                  this.claimError
                    ? html`<span class="error"
                        >${t("master.claim_error")}</span
                      >`
                    : ""
                }
                <button type="button" @click=${this.claim}>
                  ${t("master.claim")}
                </button>
              </div>`
            : ""
        }
        ${
          this.sizes
            ? html`<pre class="sizes" @click=${() => (this.sizes = undefined)}>
${this.sizes.map(([name, value]) => `${name}: ${value}`).join("\n")}</pre>`
            : ""
        }
        <div class="schema" @click=${this.onClick}></div>
      </div>
      ${
        this.zoomed
          ? html`<button
              type="button"
              class="unzoom"
              @click=${() => this.zoom?.reset()}
            >
              1:1
            </button>`
          : ""
      }`;
  }

  protected override updated(): void {
    const container = this.renderRoot.querySelector<HTMLElement>(".schema");
    this.toggleAttribute("zoomed", this.zoomed);
    // Only where the schematic fills the view: in a card among others two
    // fingers zoom the page as usual.
    if (container && this.hasAttribute("fit") && !this.zoom) {
      this.zoom = new PinchZoom(
        container,
        () => container.querySelector("svg"),
        (zoomed) => (this.zoomed = zoomed),
      );
    }
    if (!container || !this.source || !this.hass || !this.data) return;
    const key = JSON.stringify([
      this.source.file,
      this.appearance,
      this.language,
    ]);
    if (!this.schema || this.schemaKey !== key) {
      this.zoom?.reset();
      this.schema = new Schema(
        this.source.text,
        this.appearance,
        this.language,
      );
      this.schemaKey = key;
      container.replaceChildren(this.schema.svg);
    }
    this.schema.update(this.hass, this.data);
  }

  private onClick(event: Event): void {
    // the drawing of the bypass valve (its group holds the flap; not its value):
    // a double tap shows the sizes
    const valve = (event.target as Element | null)?.closest?.("g");
    if (valve?.querySelector(`:scope > [id="${BYPASS_FLAP}"]`)) {
      this.onPressClick(BYPASS_FLAP, "", () => this.toggleSizes());
      return;
    }
    const button = (event.target as Element | null)?.closest?.("[data-press]");
    if (button) {
      this.onPressClick(
        button.getAttribute("data-press") ?? "",
        button.getAttribute("data-action") ?? "",
      );
      return;
    }
    const target = (event.target as Element | null)?.closest?.("[data-entity]");
    const entityId = target?.getAttribute("data-entity");
    if (!entityId) return;
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        detail: { entityId },
        bubbles: true,
        composed: true,
      }),
    );
  }

  /** Two clicks (or taps) on the same button within this time press it. */
  static readonly DOUBLE_CLICK_MS = 400;
  private lastPress?: { entityId: string; at: number };

  /** Show or hide the sizes of the screen and the view (for reports of cut off views). */
  private toggleSizes(): void {
    this.sizes = this.sizes ? undefined : measureSizes(this);
  }

  private onPressClick(
    entityId: string,
    action: string,
    pressed: () => void = () => void this.press(entityId, action),
  ): void {
    const now = Date.now();
    const last = this.lastPress;
    if (
      !last ||
      last.entityId !== entityId ||
      now - last.at > DaikinHeatPumpView.DOUBLE_CLICK_MS
    ) {
      this.lastPress = { entityId, at: now };
      return;
    }
    this.lastPress = undefined;
    pressed();
  }

  /** Press a button entity; a short message tells the result (texts "action.<value ID>_…"). */
  private async press(entityId: string, action: string): Promise<void> {
    if (!this.hass) return;
    const t = (key: string): string => localize(this.language, key);
    let message: string;
    try {
      await this.hass.callWS({
        type: "call_service",
        domain: "button",
        service: "press",
        target: { entity_id: entityId },
      });
      message = t(`action.${action}_started`);
    } catch (err) {
      const reason = await this.errorText(err);
      const failed = t(`action.${action}_failed`);
      message = reason ? `${failed}: ${reason}` : failed;
    }
    this.dispatchEvent(
      new CustomEvent("hass-notification", {
        detail: { message },
        bubbles: true,
        composed: true,
      }),
    );
  }

  /**
   * Text of a service error in the language of the user: Home Assistant sends
   * the English message and the translation key of the integration.
   */
  private async errorText(err: unknown): Promise<string | undefined> {
    const error = err as ServiceError | undefined;
    const domain = error?.translation_domain;
    const key = error?.translation_key;
    if (domain && key && this.hass?.loadBackendTranslation) {
      try {
        const loaded = await this.hass.loadBackendTranslation(
          "exceptions",
          domain,
        );
        const translate =
          typeof loaded === "function"
            ? (loaded as Localize)
            : this.hass.localize?.bind(this.hass);
        const text = translate?.(
          `component.${domain}.exceptions.${key}.message`,
          error.translation_placeholders ?? {},
        );
        if (text) return text;
      } catch {
        // the English message below
      }
    }
    return error?.message;
  }

  static override styles = [
    updateNoticeStyles,
    css`
      :host {
        display: block;
        position: relative;
      }
      .schema {
        /* a double tap presses a button instead of zooming */
        touch-action: manipulation;
      }
      .schema svg {
        display: block;
        width: 100%;
        height: auto;
      }
      /* Panel and card in a panel view: in landscape the full width, at most
       the visible height (then centred); in portrait the full visible height,
       so every value stays readable without zooming, and the sides can be
       scrolled. */
      :host([fit]) .schema {
        max-height: var(--daikin-view-height, none);
        overflow: auto;
        overscroll-behavior: contain;
        /* two fingers zoom the schematic (zoom.ts), not the page */
        touch-action: pan-x pan-y;
      }
      :host([zoomed]) .schema {
        overflow: auto;
      }
      .sizes {
        position: absolute;
        left: 8px;
        top: 8px;
        z-index: 2;
        margin: 0;
        padding: 8px 10px;
        border-radius: 8px;
        background: rgba(0, 0, 0, 0.8);
        color: #fff;
        font-size: 12px;
        line-height: 1.4;
        white-space: pre;
      }
      .unzoom {
        position: absolute;
        right: 12px;
        bottom: 12px;
        z-index: 1;
        font: inherit;
        padding: 6px 14px;
        border-radius: 16px;
        border: none;
        background: var(--primary-color, #03a9f4);
        color: var(--text-primary-color, #fff);
        cursor: pointer;
        opacity: 0.9;
      }
      :host([fit]) .schema svg {
        max-height: var(--daikin-view-height, none);
      }
      @media (orientation: portrait) {
        /* exactly the visible height: only sideways, unless zoomed */
        :host([fit]:not([zoomed])) .schema {
          overflow-y: hidden;
        }
        :host([fit]) .schema svg {
          width: auto;
          max-width: none;
          height: var(--daikin-view-height, auto);
          max-height: none;
        }
      }
      .message {
        padding: 16px;
        color: var(--secondary-text-color);
      }
      /* Over the top right corner of the drawing (empty there), so that showing
       it does not move the schema; only the button takes clicks. */
      .frame {
        position: relative;
      }
      .master {
        position: absolute;
        top: 4px;
        right: 8px;
        z-index: 1;
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: 8px;
        pointer-events: none;
      }
      .master > * {
        pointer-events: auto;
      }
      .master .error {
        color: var(--error-color, #db4437);
        font-size: 0.875em;
        padding: 2px 8px;
        border-radius: 12px;
        background: var(--card-background-color, #fff);
      }
      .master button {
        font: inherit;
        font-size: 0.875em;
        padding: 4px 12px;
        border-radius: 16px;
        border: none;
        background: var(--warning-color, #ffa600);
        color: var(--text-primary-color, #fff);
        cursor: pointer;
      }
      .master button:hover {
        filter: brightness(1.1);
      }
    `,
  ];
}
