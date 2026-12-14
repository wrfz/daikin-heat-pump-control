import { afterEach, describe, expect, it, vi } from "vitest";

import "../src/main";
import {
  MAX_SHOWN,
  PAGE,
  SETTINGS_KEY,
  eventText,
  formatDevice,
  formatLine,
  lineClass,
  gzipped,
  formatTime,
  isWarning,
  loadSettings,
  saveSettings,
  type DaikinDebuggerPanel,
  type DebugDevice,
  type DebugLine,
} from "../src/debugger";
import type { StoreState } from "../src/store";
import { mockHass, settle, type MockHass } from "./helpers";

const P = "daikin_heat_pump_control/debug";
const TIME = new Date(2026, 10, 29, 14, 47, 15, 649).getTime();
const CAN_LINE: DebugLine = {
  bus: "can",
  dir: "rx",
  time: TIME,
  esp: 247577,
  can_id: "180",
  data: "D2 00 FA 01 80 00 3C",
  values: [
    {
      key: "max_dhw_loading",
      name: "component.daikin_heat_pump_control.entity.number.max_dhw_loading.name",
      value: "60 min",
    },
  ],
};

const UART_LINE: DebugLine = {
  bus: "uart",
  dir: "tx",
  time: TIME,
  esp: 1000,
  data: "03 40 20 9C",
};

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
});

const DEVICE: DebugDevice = {
  integration: "2026.11.6",
  indoor_unit: "141532",
  indoor_unit_name: "Rotex HPSU compact V4 · 508 (H/C) DB · 500 l · 141532",
  outdoor_unit: null,
  uart_protocol: "auto",
  uart_detected_protocol: "i",
  master: true,
  bridges: [
    {
      name: "hpsu-uart",
      buses: ["uart"],
      bridge: "2.0.0",
      esphome: "2026.11.1",
    },
  ],
  survey: null,
};

describe("formatting", () => {
  it("formats the time", () => {
    expect(formatTime(TIME)).toBe("14:47:15.649");
  });

  it("formats a CAN answer with the entity name", () => {
    expect(formatLine(CAN_LINE, "de", () => "Max. Ladezeit")).toBe(
      "14:47:15.649 [247577] CAN  RX 180 D2 00 FA 01 80 00 3C | " +
        "Max. Ladezeit: 60 min",
    );
  });

  it("marks unconfirmed values", () => {
    const line: DebugLine = {
      ...CAN_LINE,
      values: [
        { key: "flow_rate", name: "", value: "900 L/h", unconfirmed: true },
      ],
    };
    expect(formatLine(line, "en")).toContain("| flow_rate: 900 L/h (?)");
    // a line of the state of the integration: no ESP time, named values
    const state = formatLine(
      {
        bus: "can",
        dir: "state",
        time: 0,
        values: [
          { key: "defrost_optimization", name: "", value: "on" },
          { key: "bridge_daikin-can", name: "", value: "connected" },
          { key: "option_flow_source", name: "", value: "can" },
          { key: "something_new", name: "", value: "1" },
        ],
      },
      "de",
    );
    expect(state).toContain("[–] CAN  STATE");
    expect(state).toContain("| Abtauoptimierung: on");
    expect(state).toContain("| Bridge daikin-can: connected");
    expect(state).toContain("| Option flow_source: can");
    expect(state).toContain("| something_new: 1");
  });

  it("falls back to the key and shows requests", () => {
    expect(formatLine(CAN_LINE, "en")).toContain("| max_dhw_loading: 60 min");
    expect(formatLine(UART_LINE, "en")).toBe(
      "14:47:15.649 [1000] UART TX 03 40 20 9C",
    );
  });

  it("names the events", () => {
    expect(eventText("de", { kind: "no_answer", key: "tv" })).toBe(
      "keine Antwort: tv",
    );
    expect(eventText("en", { kind: "no_answer", register: "21" })).toBe(
      "no answer: 0x21",
    );
    expect(eventText("en", { kind: "nak" })).toBe("rejected (NAK)");
    expect(eventText("en", { kind: "overflow", count: 3 })).toBe(
      "bridge buffer overflow: 3 lost",
    );
    const line: DebugLine = {
      ...UART_LINE,
      dir: "event",
      data: undefined,
      event: { kind: "no_answer", register: "61" },
    };
    expect(formatLine(line, "en")).toBe(
      "14:47:15.649 [1000] UART -- | no answer: 0x61",
    );
  });

  it("marks faults", () => {
    expect(isWarning(CAN_LINE)).toBe(false);
    expect(isWarning({ ...CAN_LINE, event: { kind: "unknown" } })).toBe(false);
    expect(isWarning({ ...CAN_LINE, event: { kind: "detection" } })).toBe(
      false,
    );
    expect(isWarning({ ...CAN_LINE, event: { kind: "implausible" } })).toBe(
      true,
    );
  });
});

describe("device head", () => {
  it("names the models, the selection, the bridges and the survey", () => {
    const [models, versions, survey] = formatDevice(DEVICE, "en");
    expect(models).toBe(
      "Indoor unit: Rotex HPSU compact V4 · 508 (H/C) DB · 500 l · 141532 · " +
        "Outdoor unit: – · Protocol: auto (detected i) · Master: yes",
    );
    expect(versions).toBe(
      "Integration 2026.11.6 · hpsu-uart (UART): Bridge 2.0.0, ESPHome 2026.11.1",
    );
    expect(survey).toContain("No survey");
    const surveyed = formatDevice(
      {
        master: false,
        survey: {
          at: "2026-11-29T18:00:00+00:00",
          protocol: "i",
          registers: {
            "00": { result: "answer", data: "40 00" },
            "01": { result: "nak" },
            "02": { result: "nak" },
            "03": { result: "none" },
          },
        },
      },
      "de",
    );
    expect(surveyed[0]).toContain("Protokoll: – · Master: nein");
    expect(formatDevice({ master: null }, "en")[0]).toContain("Master: –");
    expect(formatDevice({ indoor_unit: "999999" }, "de")[0]).toContain(
      "Innengerät: 999999 · Außengerät: –",
    );
    expect(surveyed[1]).toBe("Integration –");
    expect(surveyed[2]).toContain("1 Antworten, 2 NAK, 1 ohne Antwort");
    expect(formatDevice(undefined, "en")).toEqual([]);
    expect(
      formatDevice(
        { uart_protocol: "auto", indoor_unit_protocol: "i" },
        "de",
      )[0],
    ).toContain("Protokoll: auto (laut Innengerät i)");
    expect(
      formatDevice(
        { integration: "2026.12.1", rocon_software: "366-02 G" },
        "de",
      )[1],
    ).toBe("Integration 2026.12.1 · Regler 366-02 G");
  });
});

describe("settings", () => {
  it("default to both buses, the newest line first and the charts tab", () => {
    expect(loadSettings()).toEqual({
      can: true,
      uart: true,
      calc: true,
      newestFirst: true,
      tab: "charts",
      span: 15 * 60 * 1000,
    });
  });

  it("ignore broken entries", () => {
    localStorage.setItem(SETTINGS_KEY, "{broken");
    expect(loadSettings().can).toBe(true);
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ can: "yes", uart: false, names: "label", tab: "x" }),
    );
    expect(loadSettings()).toEqual({
      can: true,
      uart: false,
      calc: true,
      newestFirst: true,
      tab: "charts",
      span: 15 * 60 * 1000,
    });
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ tab: "log" }));
    expect(loadSettings().tab).toBe("log");
    localStorage.setItem(SETTINGS_KEY, "null");
    expect(loadSettings().can).toBe(true);
  });

  it("survive a blocked storage", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    } as unknown as Storage;
    expect(loadSettings(blocked).newestFirst).toBe(true);
    expect(() =>
      saveSettings(
        {
          can: true,
          uart: true,
          calc: true,
          newestFirst: true,
          tab: "log",
          span: null,
        },
        blocked,
      ),
    ).not.toThrow();
  });

  it("keeps compressed files as they are for the upload", async () => {
    const packed = new Blob([new Uint8Array([0x1f, 0x8b, 1, 2])]);
    expect(await gzipped(packed)).toBe(packed);
    const plain = await gzipped(new Blob(["{}"]));
    const head = new Uint8Array(await plain.slice(0, 2).arrayBuffer());
    expect([...head]).toEqual([0x1f, 0x8b]);
  });
});

const T0 = TIME - 300 * 1000;
const STORE_LINES: DebugLine[] = Array.from({ length: 300 }, (_, i) => ({
  bus: i % 3 === 0 ? "uart" : "can",
  dir: "rx",
  time: T0 + i * 1000,
  esp: i,
  data: i % 3 === 0 ? "40 30 0D" : "D2 00 FA 01 D6 01 2C",
}));

const STORE: StoreState = {
  source: "live",
  name: null,
  recording: true,
  recording_locked: false,
  first: T0,
  last: T0 + 299 * 1000,
  lines: 300,
  buses: ["can", "uart"],
  device: DEVICE,
  values: [],
};

/** Answer of `debug/lines` from STORE_LINES, like the backend. */
function linesPage(message: Record<string, unknown>) {
  const buses = (message.buses as string[] | undefined) ?? ["can", "uart"];
  const text = ((message.text as string | undefined) ?? "").toLowerCase();
  const before = message.before as number | undefined;
  const matching = STORE_LINES.filter(
    (line) =>
      buses.includes(line.bus) &&
      (!text || JSON.stringify(line).toLowerCase().includes(text)) &&
      (before === undefined || line.time < before),
  );
  const limit = message.limit as number;
  return {
    lines: matching.slice(-limit),
    more_before: matching.length > limit,
    more_after: before !== undefined,
  };
}

/** The panel; most tests look at the log, so it opens there unless set. */
async function panel(
  answers: Record<string, unknown> = {},
  state: StoreState = STORE,
): Promise<{ element: DaikinDebuggerPanel; hass: MockHass }> {
  if (localStorage.getItem(SETTINGS_KEY) === null)
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ tab: "log" }));
  const hass = mockHass([], {
    [`${P}/info`]: { buses: ["can", "uart"], dev: false },
    [`${P}/lines`]: linesPage,
    ...answers,
  });
  hass.localize = (key: string) =>
    key.endsWith("max_dhw_loading.name") ? "Max. Ladezeit" : "";
  hass.loadBackendTranslation = vi.fn(() => Promise.resolve());
  const element = document.createElement("daikin-debugger-panel");
  element.hass = hass;
  document.body.appendChild(element);
  await settle();
  await push(element, hass, state);
  return { element, hass };
}

async function push(
  element: DaikinDebuggerPanel,
  hass: MockHass,
  state: StoreState,
): Promise<void> {
  for (const callback of hass.subscriptions[`${P}/store/subscribe`] ?? [])
    callback(state);
  await settle();
  await element.updateComplete;
  await settle();
  await element.updateComplete;
}

async function newLines(
  element: DaikinDebuggerPanel,
  hass: MockHass,
  lines: DebugLine[],
): Promise<void> {
  const callbacks = hass.subscriptions[`${P}/lines/subscribe`] ?? [];
  callbacks.at(-1)!({ lines });
  await element.updateComplete;
}

const root = (element: DaikinDebuggerPanel): ShadowRoot => element.shadowRoot!;

async function click(
  element: DaikinDebuggerPanel,
  selector: string,
): Promise<void> {
  root(element).querySelector<HTMLElement>(selector)!.click();
  await settle();
  await element.updateComplete;
  await settle();
  await element.updateComplete;
}

const shownLines = (element: DaikinDebuggerPanel): string[] =>
  [...root(element).querySelectorAll(".list .line:not(.more):not(.end)")].map(
    (line) => line.textContent ?? "",
  );

const linesCalls = (hass: MockHass) =>
  hass.calls.filter((call) => call.type === `${P}/lines`);

const text = (element: DaikinDebuggerPanel, selector: string): string =>
  root(element).querySelector(selector)?.textContent?.replace(/\s+/g, " ") ??
  "";

/** Scroll the list as the user does (jsdom has no layout). */
async function scroll(
  element: DaikinDebuggerPanel,
  top: number,
): Promise<void> {
  const list = root(element).querySelector<HTMLElement>(".list")!;
  Object.defineProperty(list, "scrollTop", {
    value: top,
    configurable: true,
    writable: true,
  });
  list.dispatchEvent(new Event("scroll"));
  await element.updateComplete;
  await settle();
  await element.updateComplete;
}

describe("debugger panel", () => {
  it("shows the newest page of the store with its head", async () => {
    const { element, hass } = await panel();
    expect(hass.loadBackendTranslation).toHaveBeenCalledWith(
      "entity",
      "daikin_heat_pump_control",
    );
    expect(linesCalls(hass)[0]).toMatchObject({
      limit: PAGE,
      buses: ["can", "uart"],
    });
    expect(linesCalls(hass)[0]).not.toHaveProperty("before");
    const lines = shownLines(element);
    expect(lines).toHaveLength(PAGE);
    expect(lines[0]).toBe(formatLine(STORE_LINES.at(-1)!, "en"));
    expect(text(element, ".head")).toContain("Indoor unit");
    expect(text(element, ".source")).toContain("Source: live");
    expect(text(element, ".source")).toContain("Recording");
    expect(text(element, ".source")).toContain("300 lines");
    expect(text(element, ".time")).toContain("● live");

    // older lines of the time span, until its start
    await click(element, ".line.more");
    expect(linesCalls(hass).at(-1)).toMatchObject({
      before: STORE_LINES[100]!.time,
    });
    expect(shownLines(element)).toHaveLength(300);
    expect(text(element, ".line.end")).toContain("Start of the data");

    // oldest first
    await click(element, ".newest-first");
    expect(shownLines(element)[0]).toBe(formatLine(STORE_LINES[0]!, "en"));
    expect(loadSettings().newestFirst).toBe(false);
  });

  it("filters by bus and text in the backend", async () => {
    const { element, hass } = await panel();
    const can = root(element).querySelector<HTMLInputElement>(".bus-can")!;
    can.checked = false;
    can.dispatchEvent(new Event("change"));
    await settle();
    await element.updateComplete;
    await settle();
    expect(linesCalls(hass).at(-1)).toMatchObject({ buses: ["uart"] });
    expect(loadSettings().can).toBe(false);
    expect(shownLines(element).every((line) => line.includes("UART"))).toBe(
      true,
    );
    // the text filter waits until typing pauses
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const filter = root(element).querySelector<HTMLInputElement>(".filter")!;
      filter.value = "40 30";
      filter.dispatchEvent(new Event("input"));
      vi.advanceTimersByTime(300);
    } finally {
      vi.useRealTimers();
    }
    await settle();
    await element.updateComplete;
    await settle();
    expect(linesCalls(hass).at(-1)).toMatchObject({ text: "40 30" });
    const subscribe = hass.subscribed.filter(
      (call) => call.type === `${P}/lines/subscribe`,
    );
    expect(subscribe.at(-1)).toMatchObject({ buses: ["uart"], text: "40 30" });
    expect(subscribe.at(-1)).not.toHaveProperty("calc");

    // the lines of computed values can be left out
    const calc = root(element).querySelector<HTMLInputElement>(".calc")!;
    expect(calc.checked).toBe(true);
    calc.checked = false;
    calc.dispatchEvent(new Event("change"));
    await settle();
    await element.updateComplete;
    await settle();
    expect(linesCalls(hass).at(-1)).toMatchObject({ calc: false });
    expect(
      hass.subscribed
        .filter((call) => call.type === `${P}/lines/subscribe`)
        .at(-1),
    ).toMatchObject({ calc: false });
    expect(loadSettings().calc).toBe(false);
  });

  it("shows the lines of computed values", () => {
    const line: DebugLine = {
      bus: "can",
      dir: "calc",
      time: CAN_LINE.time,
      esp: 1,
      values: [{ key: "system_diagnosis", name: "", value: "ok" }],
    };
    expect(formatLine(line, "en")).toContain(
      "CAN  CALC | system_diagnosis: ok",
    );
    expect(lineClass(line)).toBe("line calc");
  });

  it("adds new live lines and holds the list when it is scrolled", async () => {
    const { element, hass } = await panel();
    const line: DebugLine = { ...CAN_LINE, time: STORE.last! + 1000 };
    await newLines(element, hass, [line]);
    expect(shownLines(element)[0]).toContain("[247577] CAN  RX 180");

    // scrolled away from the newest lines: held, nothing is added
    await scroll(element, 120);
    expect(text(element, ".held")).toContain("held · 0 new lines");
    expect(root(element).querySelector(".jump")).not.toBeNull();
    expect(text(element, ".time")).not.toContain("● live");
    await newLines(element, hass, [
      { ...line, time: line.time + 1000, esp: 9 },
    ]);
    expect(shownLines(element)[0]).toContain("[247577] CAN  RX 180");
    await push(element, hass, { ...STORE, lines: 305, last: line.time + 5000 });
    expect(text(element, ".held")).toContain("5 new lines");

    // back at the newest lines: following again
    await scroll(element, 0);
    expect(text(element, ".time")).toContain("● live");
    const calls = linesCalls(hass).length;

    // the floating button follows as well
    await scroll(element, 80);
    await click(element, ".jump");
    expect(text(element, ".time")).toContain("● live");
    expect(linesCalls(hass).length).toBeGreaterThan(calls);
  });

  it("keeps at most a limit of lines while following", async () => {
    const { element, hass } = await panel();
    const many = Array.from({ length: MAX_SHOWN + 10 }, (_, i) => ({
      ...UART_LINE,
      time: STORE.last! + 1 + i,
    }));
    await newLines(element, hass, many);
    expect(shownLines(element)).toHaveLength(MAX_SHOWN);
    expect(root(element).querySelector(".line.more")).not.toBeNull();
  });

  it("keeps the chosen time span over a reload", async () => {
    let { element } = await panel();
    root(element).querySelectorAll<HTMLElement>(".span")[4]!.click();
    await element.updateComplete;
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!).span).toBe(3600000);
    element.remove();
    ({ element } = await panel());
    expect(
      root(element)
        .querySelectorAll<HTMLElement>(".span")[4]!
        .classList.contains("chosen"),
    ).toBe(true);
    // the whole store stays as well; an unknown length falls back to 15 min
    root(element).querySelectorAll<HTMLElement>(".span")[0]!.click();
    await element.updateComplete;
    expect(loadSettings().span).toBeNull();
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ span: 7 }));
    expect(loadSettings().span).toBe(15 * 60 * 1000);
  });

  it("chooses and pages the time span", async () => {
    const { element, hass } = await panel();
    const spans = [...root(element).querySelectorAll<HTMLElement>(".span")];
    expect(spans.map((span) => span.textContent?.trim())).toEqual([
      "All",
      "5 min",
      "15 min",
      "30 min",
      "1 h",
      "2 h",
      "5 h",
      "12 h",
      "24 h",
    ]);
    expect(spans[2]!.classList.contains("chosen")).toBe(true);
    // 1 min of the store: no such button, use the whole store first
    spans[0]!.click();
    await settle();
    await element.updateComplete;
    expect(
      root(element).querySelector<HTMLButtonElement>(".previous")!.disabled,
    ).toBe(true);
    expect(
      root(element).querySelector<HTMLButtonElement>(".next")!.disabled,
    ).toBe(true);

    // a store of 10 min, 5 min shown: back and forth
    const longer = {
      ...STORE,
      first: STORE.last! - 10 * 60 * 1000,
    };
    await push(element, hass, longer);
    await click(element, ".span:nth-of-type(2)");
    await click(element, ".previous");
    const end = STORE.last! - 5 * 60 * 1000;
    expect(linesCalls(hass).at(-1)).toMatchObject({ before: end + 1 });
    expect(text(element, ".held")).toContain("held");
    expect(text(element, ".held")).not.toContain("scroll");
    expect(
      root(element).querySelector<HTMLButtonElement>(".previous")!.disabled,
    ).toBe(true);
    await click(element, ".next");
    expect(text(element, ".time")).toContain("● live");

    // emptied: following again
    await click(element, ".previous");
    await push(element, hass, { ...STORE, lines: 0, first: null, last: null });
    expect(text(element, ".time")).not.toContain("held");
  });

  it("controls the store: recording, clearing, saving and export", async () => {
    const link = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    const { element, hass } = await panel({
      [`${P}/store/save`]: { recording_id: "x" },
      "auth/sign_path": { path: "/api/x?authSig=1" },
    });
    await click(element, ".record-stop");
    expect(hass.calls.at(-1)).toEqual({ type: `${P}/store/record`, on: false });
    await push(element, hass, { ...STORE, recording: false });
    expect(text(element, ".source")).toContain("Stopped");
    expect(root(element).querySelector(".live")).toBeNull();
    await click(element, ".record-start");
    expect(hass.calls.at(-1)).toEqual({ type: `${P}/store/record`, on: true });

    await click(element, ".save");
    expect(hass.calls.at(-1)).toEqual({ type: `${P}/store/save` });
    expect(text(element, ".info.ok")).toContain("Saved as a recording");

    await click(element, ".export");
    expect(hass.calls.at(-1)).toEqual({
      type: "auth/sign_path",
      path: "/api/daikin_heat_pump_control/debug/export",
    });
    expect(link).toHaveBeenCalled();

    await click(element, ".clear");
    expect(hass.calls).toContainEqual({ type: `${P}/store/clear` });

    // while a recording runs, taking the live lines cannot be stopped
    await push(element, hass, { ...STORE, recording_locked: true });
    expect(
      root(element).querySelector<HTMLButtonElement>(".record-stop")!.disabled,
    ).toBe(true);
    expect(text(element, ".source")).toContain("(recording)");
  });

  it("tells why an action did not work", async () => {
    const { element, hass } = await panel({
      [`${P}/store/save`]: { code: "busy" },
      [`${P}/store/record`]: { code: "strange" },
      "auth/sign_path": new Error("no"),
    });
    await click(element, ".save");
    expect(text(element, ".info.error")).toContain(
      "Not possible during a recording",
    );
    await click(element, ".record-stop");
    expect(text(element, ".info.error")).toContain("did not work (strange)");
    await click(element, ".export");
    expect(text(element, ".info.error")).toContain("did not work");
    expect(hass.calls.length).toBeGreaterThan(0);
  });

  it("imports a log file into the store", async () => {
    const { element, hass } = await panel();
    const uploads: { path: string; body: Blob }[] = [];
    let status = 200;
    hass.fetchWithAuth = (path: string, init?: RequestInit) => {
      uploads.push({ path, body: init!.body as Blob });
      return Promise.resolve(
        new Response(status === 200 ? "{}" : "no_lines", { status }),
      );
    };
    const input =
      root(element).querySelector<HTMLInputElement>(".import-file")!;
    const chooser = vi
      .spyOn(input, "click")
      .mockImplementation(() => undefined);
    await click(element, ".import");
    expect(chooser).toHaveBeenCalled();
    // compressing runs outside the microtasks: wait until the import is done
    const choose = async (file: File): Promise<void> => {
      Object.defineProperty(input, "files", {
        value: [file],
        configurable: true,
      });
      input.dispatchEvent(new Event("change"));
      await vi.waitFor(async () => {
        await element.updateComplete;
        expect(
          (element as unknown as { importing?: string }).importing,
        ).toBeUndefined();
      });
      await settle();
      await element.updateComplete;
    };
    await choose(new File(["{}"], "my log.json"));
    expect(uploads[0]!.path).toBe(
      "/api/daikin_heat_pump_control/debug/import?name=my%20log.json",
    );
    const head = new Uint8Array(
      await uploads[0]!.body.slice(0, 2).arrayBuffer(),
    );
    expect([...head]).toEqual([0x1f, 0x8b]);
    expect(root(element).querySelector(".info")).toBeNull();

    status = 400;
    await choose(new File(["{}"], "x.json"));
    expect(text(element, ".info.error")).toContain(
      "Import of “x.json” failed: no log lines found",
    );
    hass.fetchWithAuth = () => Promise.reject(new Error("offline"));
    await choose(new File(["{}"], "y.json"));
    expect(text(element, ".info.error")).toContain("did not work");
  });

  it("shows a loaded recording or import with the way back", async () => {
    const { element, hass } = await panel(
      {},
      {
        ...STORE,
        source: "recording",
        name: "20261201T171915Z",
        recording: false,
      },
    );
    expect(text(element, ".source")).toContain("Source: recording of");
    expect(root(element).querySelector(".record-stop")).toBeNull();
    expect(root(element).querySelector(".clear")).toBeNull();
    expect(root(element).querySelector(".live")).toBeNull();
    const recordings = root(element).querySelector(
      "daikin-debugger-recordings",
    ) as HTMLElement & { loaded?: string };
    expect(recordings.loaded).toBe("20261201T171915Z");
    await click(element, ".live-again");
    expect(hass.calls).toContainEqual({ type: `${P}/store/clear` });
    await push(element, hass, {
      ...STORE,
      source: "import",
      name: "maik.json.gz",
    });
    expect(text(element, ".source")).toContain("Source: import “maik.json.gz”");
  });

  it("opens the charts first, before the log", async () => {
    localStorage.setItem(SETTINGS_KEY, "{}");
    const { element } = await panel();
    const tabs = [...root(element).querySelectorAll(".tab")].map((tab) =>
      tab.textContent?.trim(),
    );
    expect(tabs).toEqual(["Charts", "Log"]);
    expect(
      root(element).querySelector("daikin-debugger-charts"),
    ).not.toBeNull();
    expect(root(element).querySelector(".tab-charts.on")).not.toBeNull();
  });

  it("opens the charts for a stored registers tab", () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ tab: "registers" }));
    expect(loadSettings().tab).toBe("charts");
  });

  it("switches to the charts and keeps the tab", async () => {
    const { element } = await panel();
    await click(element, ".tab-charts");
    const charts = root(element).querySelector(
      "daikin-debugger-charts",
    ) as HTMLElement & { store?: StoreState };
    expect(charts).not.toBeNull();
    expect(charts.store?.lines).toBe(300);
    // the bus filter of the log does not apply to the charts
    expect(root(element).querySelector(".bus-can")).toBeNull();
    expect(root(element).querySelector(".bus-uart")).toBeNull();
    expect(charts).not.toHaveProperty("buses");
    expect(root(element).querySelector(".list")).toBeNull();
    expect(loadSettings().tab).toBe("charts");
  });

  it("names the values by entity name and copies the list", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    STORE_LINES.push({ ...CAN_LINE, time: STORE.last! + 500 });
    try {
      const { element } = await panel();
      expect(shownLines(element)[0]).toContain("Max. Ladezeit: 60 min");
      expect(root(element).querySelector(".names")).toBeNull();
      await click(element, ".copy");
      const copied = (writeText.mock.calls[0] as unknown as [string])[0];
      expect(copied.split("\n")[0]).toContain("Indoor unit");
      expect(copied).toContain("Max. Ladezeit: 60 min");
      expect(text(element, ".copy")).toContain("Copied");
    } finally {
      STORE_LINES.pop();
      vi.unstubAllGlobals();
    }
  });

  it("tells when the integration or the store is missing", async () => {
    const hass = mockHass([], {
      [`${P}/info`]: new Error("not loaded"),
    });
    hass.connection.subscribeMessage = () =>
      Promise.reject({ code: "no_store" });
    const element = document.createElement("daikin-debugger-panel");
    element.hass = hass;
    document.body.appendChild(element);
    await settle();
    await element.updateComplete;
    expect(text(element, ".page")).toContain("not set up or not loaded");
    expect(text(element, ".page")).toContain("debug panel is switched off");
  });
});
