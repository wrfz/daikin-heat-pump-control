import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_DECODING,
  REGISTERS_KEY,
  asTimeline,
  decode,
  decodedPoints,
  loadRegisterSettings,
  registerText,
  type DaikinDebuggerRegisters,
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

describe("registers tab", () => {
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

  async function tab() {
    const hass = mockHass([], {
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
    });
    const element = document.createElement(
      "daikin-debugger-registers",
    ) as DaikinDebuggerRegisters;
    element.hass = hass;
    element.store = STORE;
    element.range = { start: 1000, end: 3000, following: false };
    document.body.appendChild(element);
    await settle();
    await element.updateComplete;
    return { element, hass };
  }
  const root = (element: HTMLElement) => element.shadowRoot!;
  const rows = (element: HTMLElement) =>
    [...root(element).querySelectorAll("tr.register")].map((row) =>
      row.textContent?.replace(/\s+/g, " ").trim(),
    );

  it("lists registers with unknown changing bytes; the filters widen it", async () => {
    const { element } = await tab();
    expect(rows(element)).toEqual(["UART 20 3 2"]);
    const changing =
      root(element).querySelector<HTMLInputElement>(".changing-only")!;
    changing.checked = false;
    changing.dispatchEvent(new Event("change"));
    await element.updateComplete;
    expect(rows(element)).toEqual(["UART 20 3 1 2", "UART 21 0 0"]);
  });

  it("decodes a chosen byte with the values to compare", async () => {
    const { element, hass } = await tab();
    root(element)
      .querySelector<HTMLButtonElement>("tr.register .byte")!
      .click();
    await settle();
    await element.updateComplete;
    await settle();
    await element.updateComplete;
    expect(
      hass.calls.some(
        (call) =>
          call.type === "daikin_heat_pump_control/debug/register/raw" &&
          call.register === "uart.20",
      ),
    ).toBe(true);
    expect(root(element).querySelector(".detail h3")?.textContent).toBe(
      "UART 20",
    );
    expect(
      root(element).querySelector<HTMLSelectElement>("select.byte")!.value,
    ).toBe("2");
    // the values to compare: the same lists as the charts
    const picker = root(element).querySelector<
      HTMLElement & { updateComplete: Promise<boolean> }
    >(".compare daikin-value-picker")!;
    root(element)
      .querySelector<HTMLButtonElement>(
        ".compare .combo.measurement .combo-button",
      )!
      .click();
    await picker.updateComplete;
    const box = root(element).querySelector<HTMLInputElement>(
      ".compare .panel .value input",
    )!;
    box.checked = true;
    box.dispatchEvent(new Event("change"));
    await settle();
    await element.updateComplete;
    await settle();
    expect(
      hass.calls.some(
        (call) =>
          call.type === "daikin_heat_pump_control/debug/series/get" &&
          (call.ids as string[]).includes("uart.tv"),
      ),
    ).toBe(true);
  });

  it("keeps filters, register, decoding and values to compare over a reload", async () => {
    let { element } = await tab();
    root(element)
      .querySelector<HTMLButtonElement>("tr.register .byte")!
      .click();
    await settle();
    await element.updateComplete;
    const format =
      root(element).querySelector<HTMLSelectElement>("select.format")!;
    format.value = "s16le";
    format.dispatchEvent(new Event("change"));
    await element.updateComplete;
    element.remove();
    ({ element } = await tab());
    await settle();
    await element.updateComplete;
    expect(root(element).querySelector(".detail h3")?.textContent).toBe(
      "UART 20",
    );
    expect(
      root(element).querySelector<HTMLSelectElement>("select.format")!.value,
    ).toBe("s16le");
    expect(
      root(element).querySelector<HTMLSelectElement>("select.byte")!.value,
    ).toBe("2");
    // broken entries fall back to the defaults
    localStorage.setItem(
      REGISTERS_KEY,
      JSON.stringify({
        unknownOnly: "x",
        decodings: { a: { offset: 1 } },
        compare: [1, "can.tv"],
      }),
    );
    const settings = loadRegisterSettings();
    expect(settings.unknownOnly).toBe(true);
    expect(settings.decodings).toEqual({});
    expect(settings.compare).toEqual(["can.tv"]);
    localStorage.setItem(REGISTERS_KEY, "{broken");
    expect(loadRegisterSettings().filter).toBe("");
  });
});
