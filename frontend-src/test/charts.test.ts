import { afterEach, describe, expect, it, vi } from "vitest";

import "../src/main";
import {
  CHARTS_KEY,
  REFRESH_MS,
  buildHistory,
  chartEntityId,
  historyStates,
  loadHaCharts,
  loadSelection,
  type DaikinDebuggerCharts,
  type ValueTexts,
} from "../src/charts";
import {
  recordingTime,
  spanText,
  viewRange,
  type StoreState,
  type StoreValue,
} from "../src/store";
import { mockHass, settle } from "./helpers";

const GET = "daikin_heat_pump_control/debug/series/get";

const TV: StoreValue = {
  id: "can.tv",
  bus: "can",
  key: "tv",
  name: "component.daikin_heat_pump_control.entity.sensor.tv.name",
  kind: "number",
  unit: "°C",
  group: "dashboard",
};
const TV_UART: StoreValue = { ...TV, id: "uart.tv", bus: "uart" };
const PRESSURE: StoreValue = {
  id: "uart.refrigerant_pressure",
  bus: "uart",
  key: "refrigerant_pressure",
  name: "",
  kind: "number",
  unit: "bar",
};
const PUMP: StoreValue = {
  id: "can.status_kesselpumpe",
  bus: "can",
  key: "status_kesselpumpe",
  name: "component.daikin_heat_pump_control.entity.binary_sensor.status_kesselpumpe.name",
  kind: "binary",
  unit: null,
};
const MODE: StoreValue = {
  id: "can.mode_of_operating",
  bus: "can",
  key: "mode_of_operating",
  name: "component.daikin_heat_pump_control.entity.sensor.mode_of_operating.name",
  kind: "text",
  unit: null,
  group: "dashboard",
};

const TEXTS: ValueTexts = {
  label: (value) => `${value.key} (${value.bus.toUpperCase()})`,
  state: (_value, state) => `«${state}»`,
  unknown: "?",
};

const SERIES = {
  "can.tv": [
    [1000, 30],
    [2000, null],
    [3000, 31.5],
  ],
  "uart.tv": [[1000, 30.2]],
  "uart.refrigerant_pressure": [[1000, 18]],
  "can.status_kesselpumpe": [
    [1000, "on"],
    [2000, "off"],
  ],
  "can.mode_of_operating": [
    [1000, "heating"],
    [2000, null],
    [3000, "defrosting"],
  ],
} as Record<string, [number, number | string | null][]>;

afterEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
});

describe("charts", () => {
  it("names the elements it could not load", async () => {
    expect(await loadHaCharts(10, {})).toEqual(["state-history-charts"]);
  });

  it("loads the charts through the card helpers", async () => {
    const created: string[] = [];
    const scope = {
      loadCardHelpers: () =>
        Promise.resolve({
          createCardElement: (config: Record<string, unknown>) => {
            created.push(config.type as string);
            if (!customElements.get("state-history-charts"))
              customElements.define(
                "state-history-charts",
                class extends HTMLElement {},
              );
            return document.createElement("div");
          },
        }),
    };
    expect(await loadHaCharts(100, scope)).toEqual([]);
    expect(created).toEqual(["history-graph"]);
    // once there, nothing is created again
    expect(await loadHaCharts(100, scope)).toEqual([]);
    expect(created).toHaveLength(1);
  });

  it("builds the history: lines per unit, time lines in order", () => {
    const history = buildHistory(
      [MODE, TV, PUMP, PRESSURE, TV_UART],
      SERIES,
      TEXTS,
    );
    expect(history.line.map((chart) => chart.unit)).toEqual(["°C", "bar"]);
    expect(history.line[0]!.data.map((entity) => entity.name)).toEqual([
      "tv (CAN)",
      "tv (UART)",
    ]);
    expect(history.line[0]!.data[0]!.states).toEqual([
      { state: "30", last_changed: 1000 },
      { state: "unknown", last_changed: 2000 },
      { state: "31.5", last_changed: 3000 },
    ]);
    expect(history.timeline.map((entity) => entity.entity_id)).toEqual([
      "sensor.daikin_log_can_mode_of_operating",
      "binary_sensor.daikin_log_can_status_kesselpumpe",
    ]);
    expect(history.timeline[0]!.data).toEqual([
      { state: "heating", state_localize: "«heating»", last_changed: 1000 },
      { state: "unknown", state_localize: "?", last_changed: 2000 },
      {
        state: "defrosting",
        state_localize: "«defrosting»",
        last_changed: 3000,
      },
    ]);
    // a value without points is left out
    expect(buildHistory([TV], {}, TEXTS)).toEqual({ line: [], timeline: [] });
    expect(chartEntityId({ ...TV, key: "4_way_valve" })).toBe(
      "sensor.daikin_log_can_4_way_valve",
    );
  });

  it("gives the values of a history states for the charts", () => {
    const states = historyStates(buildHistory([TV, PUMP, MODE], SERIES, TEXTS));
    expect(states["sensor.daikin_log_can_tv"]?.attributes).toMatchObject({
      unit_of_measurement: "°C",
      state_class: "measurement",
    });
    expect(
      states["binary_sensor.daikin_log_can_status_kesselpumpe"]?.state,
    ).toBe("off");
    expect(
      states["sensor.daikin_log_can_mode_of_operating"]?.attributes,
    ).toMatchObject({
      device_class: "enum",
      options: ["heating", "defrosting"],
    });
  });

  it("keeps the chosen values in the browser", () => {
    expect(loadSelection()).toEqual([]);
    localStorage.setItem(CHARTS_KEY, "{broken");
    expect(loadSelection()).toEqual([]);
    localStorage.setItem(
      CHARTS_KEY,
      JSON.stringify({ selected: ["can.tv", 3] }),
    );
    expect(loadSelection()).toEqual(["can.tv"]);
    localStorage.setItem(CHARTS_KEY, "null");
    expect(loadSelection()).toEqual([]);
  });

  it("works out the time span of the views", () => {
    const store = { first: 1000, last: 9000 } as StoreState;
    expect(viewRange(store, undefined, undefined)).toEqual({
      start: 1000,
      end: 9000,
      following: true,
    });
    expect(viewRange(store, 2000, undefined)).toEqual({
      start: 7000,
      end: 9000,
      following: true,
    });
    expect(viewRange(store, 2000, 5000)).toEqual({
      start: 3000,
      end: 5000,
      following: false,
    });
    expect(viewRange(store, 20000, 99999).start).toBe(1000);
    expect(viewRange(undefined, undefined, undefined, 42)).toEqual({
      start: 42,
      end: 42,
      following: true,
    });
    expect(recordingTime("20261201T171915Z")?.toISOString()).toBe(
      "2026-12-01T17:19:15.000Z",
    );
    expect(recordingTime("x")).toBeUndefined();
    expect(spanText(300000)).toBe("5 min");
    expect(spanText(7200000)).toBe("2 h");
  });
});

describe("charts tab", () => {
  const STORE: StoreState = {
    source: "live",
    first: 1000,
    last: 3000,
    lines: 10,
    values: [MODE, PUMP, TV, TV_UART],
  };
  const FOLLOWING = { start: 1000, end: 3000, following: true };

  async function tab(
    answers: Record<string, unknown> = {},
    selected: string[] = [],
    store: StoreState | null = STORE,
  ) {
    if (!customElements.get("state-history-charts"))
      customElements.define(
        "state-history-charts",
        class extends HTMLElement {},
      );
    localStorage.setItem(CHARTS_KEY, JSON.stringify({ selected }));
    const hass = mockHass([], {
      [GET]: (message: Record<string, unknown>) => ({
        start:
          (message.start as number | undefined) ??
          (message.span ? 3000 - (message.span as number) : 1000),
        end: (message.end as number | undefined) ?? 3000,
        first: 1000,
        last: 3000,
        series: Object.fromEntries(
          (message.ids as string[]).map((id) => [id, SERIES[id] ?? []]),
        ),
      }),
      ...answers,
    });
    hass.localize = (key: string) =>
      ({
        [TV.name]: "Vorlauf",
        [`${MODE.name.slice(0, -5)}.state.heating`]: "Heizen",
        "component.binary_sensor.entity_component._.state.on": "An",
      })[key] ?? "";
    const element = document.createElement(
      "daikin-debugger-charts",
    ) as DaikinDebuggerCharts;
    element.hass = hass;
    element.store = store ?? undefined;
    element.range = FOLLOWING;
    document.body.appendChild(element);
    await settle();
    await element.updateComplete;
    await settle();
    await element.updateComplete;
    return { element, hass };
  }

  const root = (element: DaikinDebuggerCharts) => element.shadowRoot!;
  const gets = (hass: ReturnType<typeof mockHass>) =>
    hass.calls.filter((call) => call.type === GET);

  async function update(element: DaikinDebuggerCharts) {
    await element.updateComplete;
    await settle();
    await element.updateComplete;
  }

  /** Click the button of a value list. */
  async function toggle(element: DaikinDebuggerCharts, group: string) {
    root(element)
      .querySelector<HTMLButtonElement>(`.combo.${group} .combo-button`)!
      .click();
    await update(element);
  }

  /** Bus titles and value names of the open list, in order. */
  const labels = (element: DaikinDebuggerCharts) =>
    [...root(element).querySelectorAll(".panel .bus-title, .panel .value")].map(
      (item) =>
        item.classList.contains("bus-title")
          ? `— ${item.textContent?.trim()} —`
          : item.textContent?.replace(/\s+/g, " ").trim(),
    );
  const chips = (element: DaikinDebuggerCharts) =>
    [...root(element).querySelectorAll(".chip")].map((chip) =>
      chip.textContent?.replace("×", "").trim(),
    );

  /** Tick a value in the open list. */
  async function tick(element: DaikinDebuggerCharts, index: number) {
    const box = root(element).querySelectorAll<HTMLInputElement>(
      ".panel .value input",
    )[index]!;
    box.checked = !box.checked;
    box.dispatchEvent(new Event("change"));
    await update(element);
  }

  it("lists the values of all buses and draws the chosen ones", async () => {
    const { element, hass } = await tab({}, ["can.tv", "gone"]);
    // closed lists; the chosen values as chips
    expect(root(element).querySelector(".panel")).toBeNull();
    expect(chips(element)).toEqual(["Vorlauf (CAN)"]);
    expect(gets(hass).at(-1)).toMatchObject({ ids: ["can.tv"] });
    expect(gets(hass).at(-1)).not.toHaveProperty("start");
    expect(gets(hass).at(-1)).not.toHaveProperty("span");
    const chart = root(element).querySelector("state-history-charts") as
      (HTMLElement & { historyData?: { line: unknown[] } }) | null;
    expect(chart?.historyData?.line).toHaveLength(1);

    // choose the mode: a time line with the translated state
    await toggle(element, "dashboard");
    // CAN first, then UART, each under its title, without the bus behind
    expect(element.hasAttribute("dark")).toBe(false);
    element.hass = { ...hass, themes: { darkMode: true } };
    await update(element);
    expect(element.hasAttribute("dark")).toBe(true);
    expect(labels(element)).toEqual([
      "— CAN —",
      "mode_of_operating",
      "Vorlauf",
      "— UART —",
      "Vorlauf",
    ]);
    await tick(element, 0);
    expect(loadSelection()).toEqual([
      "can.tv",
      "gone",
      "can.mode_of_operating",
    ]);
    expect(chips(element)).toEqual([
      "Vorlauf (CAN)",
      "mode_of_operating (CAN)",
    ]);
    const history = (
      root(element).querySelector("state-history-charts") as HTMLElement & {
        historyData: { timeline: { data: { state_localize: string }[] }[] };
      }
    ).historyData;
    expect(history.timeline[0]!.data[0]!.state_localize).toBe("Heizen");

    expect(
      root(element).querySelector(".chosen .muted")?.textContent,
    ).toContain("2 of 4");

    // a chip takes its value out
    root(element).querySelector<HTMLButtonElement>(".chip .remove")!.click();
    await update(element);
    expect(loadSelection()).toEqual(["gone", "can.mode_of_operating"]);

    // clearing the selection
    root(element).querySelector<HTMLButtonElement>(".none")!.click();
    await update(element);
    expect(root(element).querySelector("state-history-charts")).toBeNull();
    expect(loadSelection()).toEqual([]);
  });

  it("lists values without data greyed, by name, with the reason", async () => {
    const { element } = await tab({}, [], {
      ...STORE,
      supported: [
        {
          id: "can.beta",
          bus: "can",
          key: "beta",
          name: "",
          group: "measurement",
        },
        {
          id: "can.zeta",
          bus: "can",
          key: "zeta",
          name: "",
          group: "measurement",
          disabled: true,
        },
      ],
    });
    // the count of the button stays with the values with data
    expect(
      root(element)
        .querySelector(".combo.measurement .combo-button")!
        .textContent?.replace(/\s+/g, " ")
        .trim(),
    ).toBe("Measurements 0/1 ▾");
    await toggle(element, "measurement");
    expect(labels(element)).toEqual([
      "— CAN —",
      "beta (no data)",
      "status_kesselpumpe",
      "zeta (entity disabled)",
    ]);
    const missing = [
      ...root(element).querySelectorAll<HTMLElement>(".panel .value.missing"),
    ];
    expect(missing).toHaveLength(2);
    expect(missing.every((item) => item.querySelector("input")!.disabled)).toBe(
      true,
    );
    // the filter finds them too
    const filter =
      root(element).querySelector<HTMLInputElement>(".panel .filter")!;
    filter.value = "zeta";
    filter.dispatchEvent(new Event("input"));
    await update(element);
    expect(labels(element)).toEqual(["— CAN —", "zeta (entity disabled)"]);
  });

  it("opens one value list at a time, with its own filter", async () => {
    const SLOPE: StoreValue = {
      id: "can.heizkurve",
      bus: "can",
      key: "heizkurve",
      name: "",
      kind: "number",
      unit: null,
      group: "setting",
    };
    const ALPHA: StoreValue = { ...PUMP, id: "can.alpha", key: "alpha" };
    const VALVES: StoreValue = {
      ...TV_UART,
      id: "uart.outdoor_4_way_valves",
      key: "outdoor_4_way_valves",
      name: "",
      group: "equipment",
    };
    const { element } = await tab({}, ["can.heizkurve"], {
      ...STORE,
      values: [TV_UART, PUMP, SLOPE, TV, ALPHA, MODE, VALVES],
    });
    const buttons = () =>
      [...root(element).querySelectorAll(".combo-button")].map((button) =>
        button.textContent?.replace(/\s+/g, " ").trim(),
      );
    expect(buttons()).toEqual([
      "Dashboard 0/3 ▾",
      "Measurements 0/2 ▾",
      "Settings 1/1 ▾",
      "Equipment 0/1 ▾",
    ]);

    // opening one closes the other; the filter gets the focus
    await toggle(element, "dashboard");
    await toggle(element, "measurement");
    expect(root(element).querySelectorAll(".panel")).toHaveLength(1);
    expect(labels(element)).toEqual(["— CAN —", "alpha", "status_kesselpumpe"]);
    const filter =
      root(element).querySelector<HTMLInputElement>(".panel .filter")!;
    expect(root(element).activeElement).toBe(filter);
    expect(
      root(element)
        .querySelector(".combo.measurement .combo-button")!
        .getAttribute("aria-expanded"),
    ).toBe("true");

    // the filter searches text and id and stays with its list
    filter.value = "STATUS";
    filter.dispatchEvent(new Event("input"));
    await update(element);
    expect(labels(element)).toEqual(["— CAN —", "status_kesselpumpe"]);
    filter.value = "can.alpha";
    filter.dispatchEvent(new Event("input"));
    await update(element);
    expect(labels(element)).toEqual(["— CAN —", "alpha"]);
    filter.value = "nothing";
    filter.dispatchEvent(new Event("input"));
    await update(element);
    expect(root(element).querySelector(".panel")?.textContent).toContain(
      "No matches",
    );
    await toggle(element, "measurement");
    expect(root(element).querySelector(".panel")).toBeNull();
    await toggle(element, "measurement");
    expect(
      root(element).querySelector<HTMLInputElement>(".panel .filter")!.value,
    ).toBe("nothing");

    // Escape and a click outside close the list; a click inside does not
    root(element)
      .querySelector(".panel .filter")!
      .dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    await update(element);
    expect(root(element).querySelector(".panel")).toBeNull();
    await toggle(element, "setting");
    root(element)
      .querySelector(".panel .filter")!
      .dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, composed: true }),
      );
    await update(element);
    expect(root(element).querySelector(".panel")).not.toBeNull();
    document.body.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    await update(element);
    expect(root(element).querySelector(".panel")).toBeNull();
    document.body.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true }),
    );

    // a list without values is locked
    element.store = { ...STORE, values: [TV_UART, VALVES] };
    await update(element);
    expect(
      root(element).querySelector<HTMLButtonElement>(
        ".combo.setting .combo-button",
      )!.disabled,
    ).toBe(true);
    // the equipment of the outdoor unit has a list of its own
    await toggle(element, "equipment");
    expect(labels(element)).toEqual(["— UART —", "outdoor_4_way_valves"]);
    element.remove();
  });

  it("asks the time span of the page", async () => {
    const { element, hass } = await tab({}, ["can.tv"]);
    element.range = { start: 2000, end: 3000, following: true };
    await update(element);
    expect(gets(hass).at(-1)).toMatchObject({ span: 1000 });
    element.range = { start: 1500, end: 2500, following: false };
    await update(element);
    expect(gets(hass).at(-1)).toMatchObject({ start: 1500, end: 2500 });
    const count = gets(hass).length;
    // the same fixed span is not asked again
    element.store = { ...STORE, lines: 11 };
    await update(element);
    expect(gets(hass)).toHaveLength(count);
  });

  it("asks again every 10 s while the span follows the store", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(100000);
    try {
      const { element, hass } = await tab({}, ["can.tv"]);
      const count = gets(hass).length;
      element.store = { ...STORE, lines: 11 };
      await update(element);
      expect(gets(hass)).toHaveLength(count);
      now.mockReturnValue(100000 + REFRESH_MS);
      element.store = { ...STORE, lines: 12 };
      await update(element);
      expect(gets(hass)).toHaveLength(count + 1);
    } finally {
      now.mockRestore();
    }
  });

  it("answers the charts' requests for the states", async () => {
    const { element } = await tab({}, ["can.tv"]);
    const chart = root(element).querySelector("state-history-charts")!;
    const answers: unknown[] = [];
    chart.dispatchEvent(
      Object.assign(
        new Event("context-request", { bubbles: true, composed: true }),
        {
          context: "states",
          subscribe: true,
          callback: (value: unknown) => answers.push(value),
        },
      ),
    );
    expect(answers).toHaveLength(1);
    expect(
      (answers[0] as Record<string, unknown>)["sensor.daikin_log_can_tv"],
    ).toBeDefined();
    await toggle(element, "dashboard");
    await tick(element, 0);
    expect(answers.length).toBeGreaterThan(1);
    chart.dispatchEvent(
      Object.assign(
        new Event("context-request", { bubbles: true, composed: true }),
        { context: "hassConfig", callback: () => answers.push("config") },
      ),
    );
    expect(answers).not.toContain("config");
  });

  it("tells an empty store, no store yet and errors", async () => {
    let { element } = await tab({}, [], { ...STORE, values: [] });
    expect(root(element).textContent).toContain("No values");
    element.remove();
    ({ element } = await tab({}, [], null));
    expect(root(element).textContent).toContain("Loading");
    element.remove();
    ({ element } = await tab({}, []));
    expect(root(element).textContent).toContain("Choose values");
    element.remove();
    ({ element } = await tab({ [GET]: { code: "boom" } }, ["can.tv"]));
    expect(root(element).textContent).toContain("could not be loaded");
  });
});
