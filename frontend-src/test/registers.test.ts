import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_DECODING,
  REGISTER_CHART,
  REGISTERS_KEY,
  arrangeRegister,
  frameRegister,
  asTimeline,
  decode,
  decodedPoints,
  loadRegisterSettings,
  registerText,
  type RegisterInfo,
} from "../src/registers";
import "../src/main";
import type { StoreState } from "../src/store";
import { mockHass, settle } from "./helpers";

describe("decoding", () => {
  const PAYLOAD = "30 00 2C 00 81 FF";

  it("reads bytes and words with sign, divisor and mask", () => {
    const at = (change: Partial<typeof DEFAULT_DECODING>) =>
      decode(PAYLOAD, { ...DEFAULT_DECODING, ...change });
    expect(at({ offset: 0 })).toBe(0x30);
    expect(at({ offset: 5, format: "s8" })).toBe(-1);
    expect(at({ offset: 2, format: "u16le" })).toBe(0x2c);
    expect(at({ offset: 2, format: "u16be" })).toBe(0x2c00);
    expect(at({ offset: 4, format: "s16le" })).toBe(-127);
    expect(at({ offset: 0, divisor: 10 })).toBeCloseTo(4.8);
    // a mask takes the bits and shifts them right
    expect(at({ offset: 0, mask: "F0" })).toBe(3);
    expect(at({ offset: 0, mask: "10" })).toBe(1);
    // beyond the payload: no value
    expect(at({ offset: 5, format: "u16be" })).toBeNull();
  });

  it("keeps the changes of the decoded value and picks the display", () => {
    const points = decodedPoints(
      [
        [1, "01 05"],
        [2, "01 06"],
        [3, "02 06"],
      ],
      { ...DEFAULT_DECODING, offset: 0 },
    );
    expect(points).toEqual([
      [1, 1],
      [3, 2],
    ]);
    expect(asTimeline(points, "auto")).toBe(true);
    expect(asTimeline(points, "line")).toBe(false);
    const many = Array.from(
      { length: 20 },
      (_, i) => [i, i] as [number, number],
    );
    expect(asTimeline(many, "auto")).toBe(false);
    expect(
      registerText({ bus: "can", source: "180", register: "FA 06 9C" }),
    ).toBe("CAN 180 FA 06 9C");
  });
});

describe("register in the charts", () => {
  const REG = "sensor.daikin_log_register_x";
  const line = (entity: string, unit = "") => ({
    unit,
    identifier: unit,
    data: [{ domain: "sensor", entity_id: entity, name: entity, states: [] }],
  });
  const timeline = (entity: string) => ({
    entity_id: entity,
    name: entity,
    data: [],
  });

  it("gives the register line a chart of its own, first", () => {
    const shared = line("sensor.cop");
    shared.data.push(line(REG).data[0]!);
    const { main, register } = arrangeRegister(
      { line: [line("sensor.tv", "°C"), shared], timeline: [] },
      REG,
    );
    expect(register).toBeUndefined();
    expect(main!.line.map((chart) => chart.identifier)).toEqual([
      REGISTER_CHART,
      "°C",
      "",
    ]);
    expect(main!.line[0]!.data.map((item) => item.entity_id)).toEqual([REG]);
    expect(main!.line[2]!.data.map((item) => item.entity_id)).toEqual([
      "sensor.cop",
    ]);
  });

  it("puts the register time line apart from other time lines", () => {
    const alone = arrangeRegister({ line: [], timeline: [timeline(REG)] }, REG);
    expect(alone.register).toBeUndefined();
    expect(alone.main!.timeline).toHaveLength(1);
    const apart = arrangeRegister(
      { line: [], timeline: [timeline(REG), timeline("sensor.mode")] },
      REG,
    );
    expect(apart.register!.timeline.map((item) => item.entity_id)).toEqual([
      REG,
    ]);
    expect(apart.main!.timeline.map((item) => item.entity_id)).toEqual([
      "sensor.mode",
    ]);
    const only = arrangeRegister(
      { line: [], timeline: [timeline(REG), timeline("x")] },
      "sensor.none",
    );
    expect(only.register).toBeUndefined();
  });

  it("frames the chart of the register and unframes the others", () => {
    const charts = document.createElement("div");
    const root = charts.attachShadow({ mode: "open" });
    const entry = (chart: Record<string, unknown>) => {
      const container = document.createElement("div");
      container.className = "entry-container";
      const element = Object.assign(document.createElement("div"), chart);
      container.appendChild(element);
      root.appendChild(container);
      return container;
    };
    const lineBox = entry({ identifier: REGISTER_CHART, data: [] });
    const timelineBox = entry({ data: [{ entity_id: REG }] });
    const other = entry({
      identifier: "°C",
      data: [{ entity_id: "sensor.tv" }],
    });
    other.dataset.daikinRegister = "";
    other.style.outlineStyle = "solid";
    frameRegister(charts, REG);
    expect(lineBox.dataset.daikinRegister).toBe("");
    expect(lineBox.style.outlineStyle).toBe("solid");
    expect(timelineBox.dataset.daikinRegister).toBe("");
    expect(other.dataset.daikinRegister).toBeUndefined();
    expect(other.style.outlineStyle).toBe("");
    // without a shadow root nothing happens
    frameRegister(document.createElement("div"), REG);
  });
});

describe("register area in the charts", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    localStorage.clear();
  });

  const REGISTERS: RegisterInfo[] = [
    {
      id: "uart.20",
      bus: "uart",
      source: null,
      register: "20",
      changes: 3,
      length: 3,
      bytes: [
        { index: 0, distinct: 3, min: 1, max: 9, changes: 2, known: true },
        { index: 1, distinct: 1, min: 0, max: 0, changes: 0, known: false },
        { index: 2, distinct: 2, min: 4, max: 5, changes: 1, known: false },
      ],
    },
    {
      id: "uart.21",
      bus: "uart",
      source: null,
      register: "21",
      changes: 0,
      length: 1,
      bytes: [
        { index: 0, distinct: 1, min: 0, max: 0, changes: 0, known: false },
      ],
    },
  ];
  const STORE: StoreState = {
    source: "live",
    first: 1000,
    last: 3000,
    lines: 10,
    values: [
      {
        id: "uart.tv",
        bus: "uart",
        key: "tv",
        name: "",
        kind: "number",
        unit: "°C",
      },
    ],
  };
  const ANSWERS = {
    "daikin_heat_pump_control/debug/registers": {
      start: 1000,
      end: 3000,
      registers: REGISTERS,
    },
    "daikin_heat_pump_control/debug/register/raw": {
      points: [
        [1000, "01 00 04"],
        [2000, "09 00 05"],
      ],
    },
    "daikin_heat_pump_control/debug/series/get": {
      start: 1000,
      end: 3000,
      first: 1000,
      last: 3000,
      series: { "uart.tv": [[1000, 30]] },
    },
  };

  async function charts() {
    const hass = mockHass([], ANSWERS);
    const element = document.createElement(
      "daikin-debugger-charts",
    ) as HTMLElement & {
      hass: unknown;
      store: StoreState;
      range: unknown;
      updateComplete: Promise<boolean>;
    };
    element.hass = hass;
    element.store = STORE;
    element.range = { start: 1000, end: 3000, following: false };
    document.body.appendChild(element);
    await update(element);
    return { element, hass };
  }
  async function update(
    element: HTMLElement & { updateComplete: Promise<boolean> },
  ) {
    for (let i = 0; i < 3; i++) {
      await settle();
      await element.updateComplete;
      const area = element.shadowRoot?.querySelector<
        HTMLElement & { updateComplete: Promise<boolean> }
      >("daikin-register-area");
      if (area) await area.updateComplete;
    }
  }
  const root = (element: HTMLElement) => element.shadowRoot!;
  const area = (element: HTMLElement) =>
    root(element).querySelector<
      HTMLElement & { updateComplete: Promise<boolean> }
    >("daikin-register-area")!;
  const areaRoot = (element: HTMLElement) => area(element).shadowRoot!;
  const toggle = (element: HTMLElement) =>
    root(element).querySelector<HTMLButtonElement>(".register-toggle")!;
  const rows = (element: HTMLElement) =>
    [...areaRoot(element).querySelectorAll("tr.register")].map((row) =>
      row.textContent?.replace(/\s+/g, " ").trim(),
    );
  const asked = (hass: ReturnType<typeof mockHass>, type: string) =>
    hass.calls.filter(
      (call) => call.type === `daikin_heat_pump_control/debug/${type}`,
    );

  it("opens and closes the area with the button; the table loads only when open", async () => {
    const { element, hass } = await charts();
    expect(toggle(element).getAttribute("aria-pressed")).toBe("false");
    expect(area(element).hasAttribute("open")).toBe(false);
    expect(asked(hass, "registers")).toHaveLength(0);
    toggle(element).click();
    await update(element);
    expect(toggle(element).getAttribute("aria-pressed")).toBe("true");
    expect(area(element).hasAttribute("open")).toBe(true);
    expect(rows(element)).toEqual(["UART 20 3 2"]);
    // the filters widen the table
    const changing =
      areaRoot(element).querySelector<HTMLInputElement>(".changing-only")!;
    changing.checked = false;
    changing.dispatchEvent(new Event("change"));
    await update(element);
    expect(rows(element)).toEqual(["UART 20 3 1 2", "UART 21 0 0"]);
    toggle(element).click();
    await update(element);
    expect(area(element).hasAttribute("open")).toBe(false);
    expect(loadRegisterSettings().open).toBe(false);
  });

  it("draws the chosen register first, as a chip, until it is removed", async () => {
    const { element, hass } = await charts();
    toggle(element).click();
    await update(element);
    areaRoot(element)
      .querySelector<HTMLButtonElement>("tr.register .byte")!
      .click();
    await update(element);
    expect(
      asked(hass, "register/raw").some((call) => call.register === "uart.20"),
    ).toBe(true);
    expect(areaRoot(element).querySelector(".detail h3")?.textContent).toBe(
      "UART 20",
    );
    expect(
      areaRoot(element).querySelector<HTMLSelectElement>("select.byte")!.value,
    ).toBe("2");
    const chip = root(element).querySelector(".register-chip");
    expect(chip?.textContent?.replace(/\s+/g, " ")).toContain(
      "◆ UART 20 · Byte 2",
    );
    // the register stays drawn with the area closed
    toggle(element).click();
    await update(element);
    expect(root(element).querySelector(".register-chip")).not.toBeNull();
    // the chip removes it
    root(element)
      .querySelector<HTMLButtonElement>(".register-chip .remove")!
      .click();
    await update(element);
    expect(root(element).querySelector(".register-chip")).toBeNull();
    expect(loadRegisterSettings().selected).toBeUndefined();
  });

  it("clears the register with the whole choice", async () => {
    localStorage.setItem(
      REGISTERS_KEY,
      JSON.stringify({ selected: "uart.20" }),
    );
    const { element } = await charts();
    expect(root(element).querySelector(".register-chip")).not.toBeNull();
    const none = root(element).querySelector<HTMLButtonElement>(".none")!;
    expect(none.disabled).toBe(false);
    none.click();
    await update(element);
    expect(root(element).querySelector(".register-chip")).toBeNull();
  });

  it("keeps area, filters, register and decoding over a reload", async () => {
    let { element } = await charts();
    toggle(element).click();
    await update(element);
    areaRoot(element)
      .querySelector<HTMLButtonElement>("tr.register .byte")!
      .click();
    await update(element);
    const format =
      areaRoot(element).querySelector<HTMLSelectElement>("select.format")!;
    format.value = "s16le";
    format.dispatchEvent(new Event("change"));
    await update(element);
    element.remove();
    ({ element } = await charts());
    expect(area(element).hasAttribute("open")).toBe(true);
    expect(areaRoot(element).querySelector(".detail h3")?.textContent).toBe(
      "UART 20",
    );
    expect(
      areaRoot(element).querySelector<HTMLSelectElement>("select.format")!
        .value,
    ).toBe("s16le");
    // broken entries fall back to the defaults
    localStorage.setItem(
      REGISTERS_KEY,
      JSON.stringify({
        open: "x",
        unknownOnly: "x",
        decodings: { a: { offset: 1 } },
      }),
    );
    const settings = loadRegisterSettings();
    expect(settings.open).toBe(false);
    expect(settings.unknownOnly).toBe(true);
    expect(settings.decodings).toEqual({});
    localStorage.setItem(REGISTERS_KEY, "{broken");
    expect(loadRegisterSettings().filter).toBe("");
  });
});
