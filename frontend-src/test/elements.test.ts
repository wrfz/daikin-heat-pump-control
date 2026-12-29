import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import "../src/main";
import { DaikinHeatPumpCard } from "../src/card";
import { editorSchema, formData } from "../src/editor";
import type { CSSResult } from "lit";

import { assetUrl, VISIBLE_HEIGHT } from "../src/view";
import type { DaikinHeatPumpCardEditor } from "../src/editor";
import { DaikinHeatPumpPanel } from "../src/panel";
import type { DaikinHeatPumpView } from "../src/view";
import { dashboard, entity, layoutSource, mockHass, settle } from "./helpers";

const ENTITIES = dashboard({ tv: "sensor.tv" });
const STATES = [entity("sensor.tv", "30", { unit_of_measurement: "°C" })];

const fetched: string[] = [];

beforeAll(() => {
  vi.stubGlobal("fetch", (url: string) => {
    fetched.push(url);
    const name = /daikin_glass_(\w+)\.svg/.exec(url)?.[1] ?? "";
    return Promise.resolve(
      name === "petrol"
        ? new Response("missing", { status: 404 })
        : new Response(layoutSource(name)),
    );
  });
});

afterEach(() => {
  document.body.replaceChildren();
});

async function view(
  hass = mockHass(STATES, { "daikin_heat_pump_control/entities": ENTITIES }),
  appearance = {},
): Promise<DaikinHeatPumpView> {
  const element = document.createElement("daikin-heat-pump-view");
  element.hass = hass;
  element.appearance = appearance;
  document.body.appendChild(element);
  await settle();
  await element.updateComplete;
  return element;
}

function setVisibility(state: "visible" | "hidden"): void {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("view", () => {
  it("tells that a dashboard is shown while the tab is visible", async () => {
    const unsubscribed: string[] = [];
    const hass = mockHass(STATES, {
      "daikin_heat_pump_control/entities": ENTITIES,
    });
    const subscribe = hass.connection.subscribeMessage;
    hass.connection.subscribeMessage = (callback, message) =>
      subscribe(callback, message).then(() => () => {
        unsubscribed.push(message.type as string);
      });
    const element = await view(hass);
    const type = "daikin_heat_pump_control/dashboard/subscribe";
    const count = () => hass.subscribed.filter((m) => m.type === type).length;
    expect(count()).toBe(1);
    setVisibility("hidden");
    await settle();
    expect(unsubscribed).toContain(type);
    setVisibility("visible");
    await settle();
    expect(count()).toBe(2);
    element.remove();
    await settle();
    expect(unsubscribed.filter((t) => t === type)).toHaveLength(2);
  });

  it("loads the layout next to the module with its version", () => {
    expect(
      assetUrl(
        "daikin_glass_light.svg",
        "http://ha/daikin/frontend/x.js?v=0.1.0",
      ),
    ).toBe("http://ha/daikin/frontend/daikin_glass_light.svg?v=0.1.0");
  });

  it("shows the schematic with the values of the integration", async () => {
    const element = await view();
    const text = element.shadowRoot!.querySelector(
      '[id="flow_can_value_text"]',
    );
    expect(text?.textContent).toBe("30.0 °C");
    expect(fetched.some((url) => url.includes("daikin_glass_light.svg"))).toBe(
      true,
    );
  });

  it("follows the dark mode", async () => {
    await view(
      mockHass(
        STATES,
        { "daikin_heat_pump_control/entities": ENTITIES },
        { dark: true },
      ),
    );
    expect(fetched.some((url) => url.includes("daikin_glass_dark.svg"))).toBe(
      true,
    );
  });

  it("opens the details of a value", async () => {
    const element = await view();
    const opened: string[] = [];
    element.addEventListener("hass-more-info", (event) =>
      opened.push((event as CustomEvent<{ entityId: string }>).detail.entityId),
    );
    const text = element.shadowRoot!.querySelector(
      '[id="flow_can_value_text"]',
    )!;
    text.dispatchEvent(
      new MouseEvent("click", { bubbles: true, composed: true }),
    );
    element
      .shadowRoot!.querySelector(".schema")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(opened).toEqual(["sensor.tv"]);
  });

  it("shows the sizes after a double tap on the bypass valve", async () => {
    const element = await view();
    const flap = element.shadowRoot!.querySelector('[id="bpv-flap"]')!;
    const valve = flap.parentElement!.firstElementChild!;
    const tap = () =>
      valve.dispatchEvent(
        new MouseEvent("click", { bubbles: true, composed: true }),
      );
    const sizes = () => element.shadowRoot!.querySelector(".sizes");
    vi.useFakeTimers({ now: 0, toFake: ["Date"] });
    try {
      tap();
      await element.updateComplete;
      expect(sizes()).toBeNull();
      vi.setSystemTime(200);
      tap();
      await element.updateComplete;
      const text = sizes()?.textContent ?? "";
      for (const name of ["screen", "safe bottom (HA)", "view height", "app"])
        expect(text, name).toContain(`${name}: `);
      // a tap on the box closes it
      (sizes() as HTMLElement).click();
      await element.updateComplete;
      expect(sizes()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("presses the hot water button on a double click", async () => {
    const BUTTON = "button.dhw_run";
    const states = [...STATES, entity(BUTTON, "2026-12-01T10:00:00+00:00")];
    const answers: Record<string, unknown> = {
      "daikin_heat_pump_control/entities": dashboard({
        tv: "sensor.tv",
        dhw_run: BUTTON,
      }),
      call_service: {},
    };
    const hass = mockHass(states, answers);
    const element = await view(hass);
    const messages: string[] = [];
    const opened: string[] = [];
    element.addEventListener("hass-notification", (event) =>
      messages.push((event as CustomEvent<{ message: string }>).detail.message),
    );
    element.addEventListener("hass-more-info", (event) =>
      opened.push((event as CustomEvent<{ entityId: string }>).detail.entityId),
    );
    const text = element.shadowRoot!.querySelector(
      '[id="dhw_run_value_text"]',
    )!;
    expect(text.textContent).toBe("Make hot water");
    const click = () =>
      text.dispatchEvent(
        new MouseEvent("click", { bubbles: true, composed: true }),
      );
    const presses = () =>
      hass.calls.filter((call) => call.type === "call_service");

    // One click does nothing, not even the more-info dialog.
    vi.useFakeTimers({ now: 0, toFake: ["Date"] });
    try {
      click();
      vi.setSystemTime(500);
      click();
      expect(presses()).toEqual([]);
      expect(opened).toEqual([]);

      // Two clicks within 400 ms press the button.
      vi.setSystemTime(800);
      click();
      await settle();
      expect(presses()).toEqual([
        {
          type: "call_service",
          domain: "button",
          service: "press",
          target: { entity_id: BUTTON },
        },
      ]);
      expect(messages).toEqual(["Hot water is being made"]);

      // A failure is reported with the English text of Home Assistant ...
      answers.call_service = {
        code: "home_assistant_error",
        message: "not master",
      };
      vi.setSystemTime(2000);
      click();
      vi.setSystemTime(2100);
      click();
      await settle();
      expect(messages.at(-1)).toBe("Make hot water failed: not master");

      // ... or, with a translation key, in the language of the user.
      answers.call_service = {
        code: "home_assistant_error",
        message: "Another instance controls the heat pump",
        translation_domain: "daikin_heat_pump_control",
        translation_key: "not_master",
      };
      const loaded: string[] = [];
      hass.loadBackendTranslation = (category, integration) => {
        loaded.push(`${category}/${integration}`);
        return Promise.resolve((key: string) =>
          key ===
          "component.daikin_heat_pump_control.exceptions.not_master.message"
            ? "Eine andere Instanz steuert"
            : "",
        );
      };
      vi.setSystemTime(3000);
      click();
      vi.setSystemTime(3100);
      click();
      await settle();
      expect(loaded).toEqual(["exceptions/daikin_heat_pump_control"]);
      expect(messages.at(-1)).toBe(
        "Make hot water failed: Eine andere Instanz steuert",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks again when the entity registry changes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const hass = mockHass(STATES, {
        "daikin_heat_pump_control/entities": ENTITIES,
      });
      const element = document.createElement("daikin-heat-pump-view");
      element.hass = hass;
      document.body.appendChild(element);
      await vi.runAllTimersAsync();
      expect(hass.calls).toHaveLength(1);
      hass.events[0]!({});
      hass.events[0]!({});
      await vi.runAllTimersAsync();
      expect(hass.calls).toHaveLength(2);
      element.remove();
    } finally {
      vi.useRealTimers();
    }
  });

  it("explains a missing integration", async () => {
    const element = await view(
      mockHass(STATES, {
        "daikin_heat_pump_control/entities": { code: "not_loaded" },
      }),
    );
    expect(element.shadowRoot!.textContent).toContain(
      "not set up or not loaded",
    );
  });

  it("reports a layout that cannot be loaded", async () => {
    const element = await view(undefined, { layout: "petrol" });
    expect(element.shadowRoot!.textContent).toContain("could not be loaded");
  });
});

describe("card", () => {
  it("checks its configuration", () => {
    const card = document.createElement("daikin-heat-pump-card");
    card.setConfig({ type: "custom:daikin-heat-pump-card", layout: "dark" });
    expect(() =>
      card.setConfig({
        type: "custom:daikin-heat-pump-card",
        layout: "neon",
      } as never),
    ).toThrow();
    expect(card.getCardSize()).toBe(12);
    expect(card.getGridOptions()).toMatchObject({ columns: "full" });
    expect(DaikinHeatPumpCard.getStubConfig()).toEqual({});
    expect(DaikinHeatPumpCard.getConfigElement().tagName.toLowerCase()).toBe(
      "daikin-heat-pump-card-editor",
    );
  });

  it("is offered in the card picker", () => {
    const cards = (window as unknown as { customCards: { type: string }[] })
      .customCards;
    expect(
      cards.filter((c) => c.type === "daikin-heat-pump-card"),
    ).toHaveLength(1);
  });

  it("shows the view", async () => {
    const card = document.createElement("daikin-heat-pump-card");
    card.setConfig({ type: "custom:daikin-heat-pump-card" });
    card.hass = mockHass(STATES, {
      "daikin_heat_pump_control/entities": ENTITIES,
    });
    document.body.appendChild(card);
    await card.updateComplete;
    const element = card.shadowRoot!.querySelector("daikin-heat-pump-view")!;
    expect(element.hass).toBe(card.hass);
  });

  it("leaves out the edges the app draws under, like the panel", () => {
    const viewHeight = (styles: unknown): string[] =>
      [styles]
        .flat(Infinity)
        .flatMap(
          (sheet) =>
            ((sheet as CSSResult).cssText.match(
              /--daikin-view-height:[^;]+;/g,
            ) ?? []) as string[],
        );
    const card = viewHeight(DaikinHeatPumpCard.styles);
    const panel = viewHeight(DaikinHeatPumpPanel.styles);
    expect(card).toHaveLength(1);
    expect(panel).toHaveLength(2);
    for (const rule of [...card, ...panel]) {
      expect(rule).toContain(VISIBLE_HEIGHT.cssText);
      expect(rule).toContain("safe-area-inset-top");
      expect(rule).toContain("safe-area-inset-bottom");
    }
  });
});

describe("editor", () => {
  it("describes the appearance", () => {
    const schema = editorSchema("de");
    expect(schema.map((item) => item.name)).toEqual([
      "layout",
      "animations",
      "background",
      "box",
      "text",
    ]);
    expect(formData({})).toEqual({
      layout: "auto",
      animations: true,
      background: { show: true },
    });
    expect(formData({ animations: false }).animations).toBe(false);
  });

  it("stores only changes and can reset", async () => {
    customElements.define("ha-form", class extends HTMLElement {});
    const editor = document.createElement(
      "daikin-heat-pump-card-editor",
    ) as DaikinHeatPumpCardEditor;
    editor.hass = mockHass([]);
    editor.setConfig({ type: "custom:daikin-heat-pump-card", layout: "dark" });
    const changes: unknown[] = [];
    editor.addEventListener("config-changed", (event) =>
      changes.push((event as CustomEvent<{ config: unknown }>).detail.config),
    );
    document.body.appendChild(editor);
    await settle();
    await editor.updateComplete;
    const form = editor.shadowRoot!.querySelector("ha-form")!;
    form.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: {
          value: {
            layout: "auto",
            background: { show: true },
            box: { fill: [1, 2, 3] },
          },
        },
      }),
    );
    editor.shadowRoot!.querySelector("button")!.click();
    expect(changes).toEqual([
      { type: "custom:daikin-heat-pump-card", box: { fill: [1, 2, 3] } },
      { type: "custom:daikin-heat-pump-card" },
    ]);
  });
});

describe("panel", () => {
  async function panel(admin: boolean, setResult?: unknown) {
    const hass = mockHass(
      STATES,
      {
        "daikin_heat_pump_control/entities": ENTITIES,
        "daikin_heat_pump_control/panel_config": { config: { layout: "dark" } },
        "daikin_heat_pump_control/panel_config/set":
          setResult ??
          ((message: { config: unknown }) => ({ config: message.config })),
      },
      { admin },
    );
    const element = document.createElement(
      "daikin-heat-pump-panel",
    ) as DaikinHeatPumpPanel;
    element.hass = hass;
    document.body.appendChild(element);
    await settle();
    await element.updateComplete;
    return { element, hass };
  }

  it("shows the stored appearance and hides the settings from users", async () => {
    const { element } = await panel(false);
    const view = element.shadowRoot!.querySelector("daikin-heat-pump-view")!;
    expect(view.appearance).toEqual({ layout: "dark" });
    expect(element.shadowRoot!.querySelector("ha-icon-button")).toBeNull();
    expect(element.shadowRoot!.querySelector(".title")!.textContent).toBe(
      "Heat pump",
    );
  });

  it("lets admins change the appearance for everybody", async () => {
    const { element, hass } = await panel(true);
    const dialog = element.shadowRoot!.querySelector("dialog")!;
    dialog.showModal = () => dialog.setAttribute("open", "");
    dialog.close = () => {
      dialog.removeAttribute("open");
      dialog.dispatchEvent(new Event("close"));
    };
    element
      .shadowRoot!.querySelector("ha-icon-button")!
      .dispatchEvent(new Event("click"));
    await settle();
    await element.updateComplete;
    expect(dialog.hasAttribute("open")).toBe(true);
    const editor = element.shadowRoot!.querySelector(
      "daikin-heat-pump-card-editor",
    )!;
    editor.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config: { layout: "light" } },
      }),
    );
    await element.updateComplete;
    const [, save] =
      element.shadowRoot!.querySelectorAll<HTMLButtonElement>(
        ".buttons button",
      );
    save!.click();
    await settle();
    await element.updateComplete;
    expect(hass.calls.at(-1)).toEqual({
      type: "daikin_heat_pump_control/panel_config/set",
      config: { layout: "light" },
    });
    expect(dialog.hasAttribute("open")).toBe(false);
    const view = element.shadowRoot!.querySelector("daikin-heat-pump-view")!;
    expect(view.appearance).toEqual({ layout: "light" });
  });

  it("keeps the dialog open when saving fails", async () => {
    const { element } = await panel(true, { code: "unauthorized" });
    const dialog = element.shadowRoot!.querySelector("dialog")!;
    dialog.showModal = () => dialog.setAttribute("open", "");
    element
      .shadowRoot!.querySelector("ha-icon-button")!
      .dispatchEvent(new Event("click"));
    await settle();
    const [cancel, save] =
      element.shadowRoot!.querySelectorAll<HTMLButtonElement>(
        ".buttons button",
      );
    save!.click();
    await settle();
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector(".error")).not.toBeNull();
    dialog.close = () => dialog.dispatchEvent(new Event("close"));
    cancel!.click();
    await element.updateComplete;
    expect(
      element.shadowRoot!.querySelector("daikin-heat-pump-card-editor"),
    ).toBeNull();
  });
});

describe("master", () => {
  const MASTER = "daikin_heat_pump_control/master/subscribe";
  const CLAIM = "daikin_heat_pump_control/master/claim";

  async function listening(
    hass: ReturnType<typeof mockHass>,
    status: { master: boolean | null; clients: number },
  ): Promise<DaikinHeatPumpView> {
    const element = await view(hass);
    for (const callback of hass.subscriptions[MASTER] ?? []) callback(status);
    await element.updateComplete;
    return element;
  }

  it("shows nothing as the only or the controlling instance", async () => {
    const hass = mockHass(STATES, {
      "daikin_heat_pump_control/entities": ENTITIES,
    });
    for (const status of [
      { master: null, clients: 0 },
      { master: null, clients: 2 },
      { master: true, clients: 2 },
    ]) {
      const element = await listening(hass, status);
      expect(element.shadowRoot!.querySelector(".master")).toBeNull();
      element.remove();
    }
  });

  it("offers to become the master while another instance controls", async () => {
    const hass = mockHass(STATES, {
      "daikin_heat_pump_control/entities": ENTITIES,
      [CLAIM]: { master: true, clients: 2 },
    });
    const element = await listening(hass, { master: false, clients: 2 });
    const banner = element.shadowRoot!.querySelector(".master");
    expect(banner?.textContent?.trim()).toBe("Become master");
    banner!.querySelector("button")!.click();
    await settle();
    expect(hass.calls.some((call) => call.type === CLAIM)).toBe(true);
    expect(element.shadowRoot!.querySelector(".master .error")).toBeNull();
  });

  it("reports a failed claim", async () => {
    const hass = mockHass(STATES, {
      "daikin_heat_pump_control/entities": ENTITIES,
      [CLAIM]: { code: "claim_failed" },
    });
    const element = await listening(hass, { master: false, clients: 2 });
    element
      .shadowRoot!.querySelector<HTMLButtonElement>(".master button")!
      .click();
    await settle();
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector(".master .error")).not.toBeNull();
  });

  it("shows nothing to other users", async () => {
    const hass = mockHass(
      STATES,
      { "daikin_heat_pump_control/entities": ENTITIES },
      { admin: false },
    );
    const element = await listening(hass, { master: false, clients: 2 });
    expect(element.shadowRoot!.querySelector(".master")).toBeNull();
  });
});
