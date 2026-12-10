import { afterEach, describe, expect, it } from "vitest";

import "../src/main";
import {
  formatDuration,
  type DaikinDefrost,
  type DefrostState,
} from "../src/defrost";
import { mockHass, settle } from "./helpers";

const SUBSCRIBE = "daikin_heat_pump_control/defrosts/subscribe";

const STATE: DefrostState = {
  periods: {
    today: { count: 2, seconds: 540 },
    month: { count: 30, seconds: 9000 },
    days_30: { count: 41, seconds: 12300 },
    season: { count: 120, seconds: 36000 },
    total: { count: 300, seconds: 90000 },
  },
  season_start: "2026-07-01",
  days: Array.from({ length: 30 }, (_, index) => ({
    date: `2026-11-${String(index + 1).padStart(2, "0")}`,
    count: index % 3,
    seconds: (index % 3) * 240,
  })),
  events: [
    {
      start: "2026-11-30T08:00:00+01:00",
      seconds: 245,
      outdoor: -1.5,
      return_temperature: 40.6,
      optimized: true,
    },
    {
      start: "2026-11-30T05:00:00+01:00",
      seconds: null,
      outdoor: null,
      return_temperature: null,
      optimized: null,
    },
  ],
  running: null,
};

afterEach(() => {
  document.body.replaceChildren();
});

async function show(answers: Record<string, unknown> = {}): Promise<{
  element: DaikinDefrost;
  push: (state: DefrostState) => Promise<void>;
}> {
  const hass = mockHass([], answers, { language: "de" });
  const element = document.createElement("daikin-defrost");
  element.hass = hass;
  document.body.appendChild(element);
  await settle();
  const push = async (state: DefrostState): Promise<void> => {
    for (const callback of hass.subscriptions[SUBSCRIBE] ?? []) callback(state);
    await element.updateComplete;
  };
  return { element, push };
}

describe("defrost tab", () => {
  it("formats durations", () => {
    expect(formatDuration(245)).toBe("4:05 min");
    expect(formatDuration(4320)).toBe("1 h 12 min");
    expect(formatDuration(null)).toBe("–");
  });

  it("shows the periods, the days and the last defrosts", async () => {
    const { element, push } = await show();
    await push(STATE);
    const root = element.shadowRoot!;
    const today = root.querySelector(".period-today")!.textContent!;
    expect(today).toContain("Heute");
    expect(today).toContain("9:00 min");
    expect(today).toContain("4:30 min");
    expect(root.querySelector(".period-season")!.textContent).toContain(
      "Heizsaison seit 01.07.2026",
    );
    expect(root.querySelectorAll(".days .bar")).toHaveLength(30);
    expect(root.querySelectorAll(".days .count")).toHaveLength(20);
    const rows = root.querySelectorAll(".events tbody tr");
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain("40,6 °C");
    expect(rows[0]!.textContent).toContain("ja");
    expect(rows[1]!.textContent).toContain("–");
    expect(root.querySelector(".running")).toBeNull();

    await push({ ...STATE, events: [], running: "2026-11-30T09:00:00+01:00" });
    expect(root.querySelector(".running")!.textContent).toContain(
      "Abtauen läuft seit",
    );
    expect(root.querySelector(".empty")).not.toBeNull();
  });

  it("explains when there are no statistics", async () => {
    const hass = mockHass([], {}, { language: "en" });
    hass.connection.subscribeMessage = () =>
      Promise.reject(new Error("no_defrosts"));
    const element = document.createElement("daikin-defrost");
    element.hass = hass;
    document.body.appendChild(element);
    await settle();
    await element.updateComplete;
    expect(
      element.shadowRoot!.querySelector(".unavailable")!.textContent,
    ).toContain("No defrost statistics");
  });
});
