import { afterEach, describe, expect, it } from "vitest";

import "../src/main";
import type { DaikinHeatPumpPanel } from "../src/panel";
import { TAB_KEY } from "../src/panel";
import {
  PROGRAM_KEY,
  clockOf,
  formatMinutes,
  formatQuarters,
  type DaikinTimePrograms,
  type TimeProgramsState,
} from "../src/time-programs";
import { mockHass, settle, type MockHass } from "./helpers";

const P = "daikin_heat_pump_control";
const SUBSCRIBE = `${P}/time_programs/subscribe`;
const SET = `${P}/time_programs/set`;

const WEEK = [
  ...Array.from({ length: 5 }, () => [[26, 89], [90, 93], null]),
  [[28, 92], null, null],
  [[28, 92], null, null],
];

function programs(extra: Partial<TimeProgramsState> = {}): TimeProgramsState {
  return {
    master: true,
    available: true,
    offset_minutes: 0,
    // a Wednesday, 12:30 on the controller
    now: "2026-12-09T12:30:00+01:00",
    programs: {
      heating_1: {
        present: true,
        days: WEEK as TimeProgramsState["programs"][string]["days"],
      },
      heating_2: { present: null, days: Array(7).fill(null) },
      hot_water_1: {
        present: true,
        days: WEEK as TimeProgramsState["programs"][string]["days"],
      },
      hot_water_2: {
        present: true,
        days: WEEK as TimeProgramsState["programs"][string]["days"],
      },
      circulation: { present: false, days: Array(7).fill(null) },
    },
    ...extra,
  };
}

async function element(answers: Record<string, unknown> = {}) {
  const hass = mockHass([], { [SET]: null, ...answers });
  const view = document.createElement(
    "daikin-time-programs",
  ) as DaikinTimePrograms;
  view.hass = hass;
  document.body.appendChild(view);
  await settle();
  return { view, hass };
}

async function push(
  view: DaikinTimePrograms,
  hass: MockHass,
  state: TimeProgramsState,
) {
  for (const callback of hass.subscriptions[SUBSCRIBE] ?? []) callback(state);
  await view.updateComplete;
}

const root = (view: Element) => view.shadowRoot as ShadowRoot;

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});

describe("time programs", () => {
  it("formats times and the clock of the controller", () => {
    expect(formatQuarters(26)).toBe("06:30");
    expect(formatQuarters(96)).toBe("24:00");
    expect(formatMinutes(605)).toBe("10:05");
    expect(clockOf("2026-12-09T12:30:00+01:00")).toEqual({
      minute: 750,
      day: 2,
    });
  });

  it("shows the week of the chosen program", async () => {
    const { view, hass } = await element();
    expect(root(view).textContent).toContain("Loading");
    await push(view, hass, programs());
    const chips = [...root(view).querySelectorAll(".chip")].map((chip) =>
      chip.textContent?.trim(),
    );
    // the missing circulation program is not offered
    expect(chips).toEqual([
      "Heating 1",
      "Heating 2",
      "Hot water 1",
      "Hot water 2",
    ]);
    const days = root(view).querySelectorAll(".day");
    expect(days).toHaveLength(7);
    const monday = days[0] as HTMLElement;
    expect(monday.textContent).toContain("06:30–22:15");
    // a short cycle tells its times in the tooltip only
    const bars = [...monday.querySelectorAll(".bar")];
    expect(bars[1]?.getAttribute("title")).toBe("22:30–23:15");
    expect(bars[1]?.textContent?.trim()).toBe("");
    expect(days[2]?.classList.contains("today")).toBe(true);
    expect(days[2]?.querySelector(".now")?.getAttribute("style")).toContain(
      "left:52.08",
    );
    // the shown program is told to the integration: it is read first
    expect(hass.subscribed.at(-1)).toEqual({
      type: SUBSCRIBE,
      program: "heating_1",
    });
    // a program not read yet
    (root(view).querySelectorAll(".chip")[1] as HTMLElement).click();
    await view.updateComplete;
    expect(localStorage.getItem(PROGRAM_KEY)).toBe("heating_2");
    expect(hass.subscribed.at(-1)).toEqual({
      type: SUBSCRIBE,
      program: "heating_2",
    });
    expect(root(view).querySelector(".day .reading")).not.toBeNull();
    expect(
      (root(view).querySelector(".day") as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("tells about the clock and the master", async () => {
    const { view, hass } = await element();
    await push(view, hass, programs({ offset_minutes: 20, master: false }));
    expect(root(view).querySelector(".clock")?.textContent).toContain(
      "Clock of the RoCon: Wed 12:30",
    );
    expect(root(view).querySelector(".warning")?.textContent).toContain(
      "not the master",
    );
    expect(
      (root(view).querySelector(".day") as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("writes the cycles of a day or block", async () => {
    const { view, hass } = await element();
    await push(view, hass, programs());
    (root(view).querySelectorAll(".day")[5] as HTMLElement).click();
    await view.updateComplete;
    const dialog = root(view).querySelector("dialog") as HTMLDialogElement;
    expect(dialog.textContent).toContain("Heating 1 · Saturday");
    const selects = dialog.querySelectorAll<HTMLSelectElement>("select.time");
    expect(selects).toHaveLength(6);
    selects[2]!.value = "21:00";
    selects[2]!.dispatchEvent(new Event("change"));
    selects[3]!.value = "22:00";
    selects[3]!.dispatchEvent(new Event("change"));
    const days = dialog.querySelector<HTMLSelectElement>("select.days")!;
    days.value = "sat_sun";
    days.dispatchEvent(new Event("change"));
    await view.updateComplete;
    (dialog.querySelector(".primary") as HTMLElement).click();
    await settle();
    expect(hass.calls.find((call) => call.type === SET)).toEqual({
      type: SET,
      program: "heating_1",
      days: "sat_sun",
      cycles: [["07:00", "23:00"], ["21:00", "22:00"], null],
    });
  });

  it("checks the cycles and shows errors of the integration", async () => {
    const { view, hass } = await element({
      [SET]: { code: "home_assistant_error", message: "rejected" },
    });
    await push(view, hass, programs());
    (root(view).querySelector(".day") as HTMLElement).click();
    await view.updateComplete;
    const dialog = root(view).querySelector("dialog") as HTMLDialogElement;
    const selects = dialog.querySelectorAll<HTMLSelectElement>("select.time");
    selects[4]!.value = "23:30";
    selects[4]!.dispatchEvent(new Event("change"));
    await view.updateComplete;
    (dialog.querySelector(".primary") as HTMLElement).click();
    await settle();
    expect(dialog.querySelector(".error")?.textContent).toContain(
      "Choose start",
    );
    expect(hass.calls.some((call) => call.type === SET)).toBe(false);
    selects[4]!.value = "";
    selects[4]!.dispatchEvent(new Event("change"));
    await view.updateComplete;
    (dialog.querySelector(".primary") as HTMLElement).click();
    await settle();
    expect(dialog.querySelector(".error")?.textContent).toContain("rejected");
  });
});

describe("panel tabs", () => {
  it("switches between schematic and time programs and keeps the tab", async () => {
    const hass = mockHass([], {
      [`${P}/entities`]: { entities: {}, info: [] },
      [`${P}/panel_config`]: { config: {} },
    });
    const panel = document.createElement(
      "daikin-heat-pump-panel",
    ) as DaikinHeatPumpPanel;
    panel.hass = hass;
    document.body.appendChild(panel);
    await settle();
    await panel.updateComplete;
    const shadow = root(panel);
    expect(shadow.querySelector("daikin-heat-pump-view")).not.toBeNull();
    const tabs = shadow.querySelectorAll<HTMLButtonElement>(".tab");
    expect([...tabs].map((tab) => tab.textContent?.trim())).toEqual([
      "Schematic",
      "Time programs",
      "Defrost",
      "Settings",
    ]);
    tabs[1]!.click();
    await panel.updateComplete;
    expect(shadow.querySelector("daikin-time-programs")).not.toBeNull();
    expect(shadow.querySelector("daikin-heat-pump-view")).toBeNull();
    expect(localStorage.getItem(TAB_KEY)).toBe("programs");
    // the appearance belongs to the schematic
    expect(shadow.querySelector("ha-icon-button")).toBeNull();
    tabs[2]!.click();
    await panel.updateComplete;
    expect(shadow.querySelector("daikin-defrost")).not.toBeNull();
    expect(localStorage.getItem(TAB_KEY)).toBe("defrost");
  });
});
