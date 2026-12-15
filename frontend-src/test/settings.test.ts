import { afterEach, describe, expect, it, vi } from "vitest";

import "../src/main";
import type { DaikinHeatPumpPanel } from "../src/panel";
import {
  backupFileName,
  formatSetting,
  type BackupSummary,
  type BackupsState,
  type ChangeEntry,
  type Comparison,
  type DaikinSettings,
} from "../src/settings";
import type { HomeAssistant } from "../src/types";
import { mockHass, settle, type MockHass } from "./helpers";

const DOMAIN = "daikin_heat_pump_control";
const BACKUPS = `${DOMAIN}/settings/backups/subscribe`;
const CHANGES = `${DOMAIN}/settings/changes/subscribe`;
const APPLY = `${DOMAIN}/settings/apply`;

const BACKUP: BackupSummary = {
  id: "20261215T080000Z",
  name: "Winter",
  created: "2026-12-15T08:00:00+00:00",
  origin: "manual",
  user: "Admin",
  device: {
    integration: "2026.12.2",
    indoor_unit: "141532",
    outdoor_unit: "RRLQ006CAV3",
    rocon_software: "366-02 G",
  },
  count: 64,
};

const STATE: BackupsState = {
  backups: [BACKUP, { ...BACKUP, id: "x", name: "Winter", origin: "auto" }],
  can: true,
  master: true,
  settings: [
    { key: "heating_curve", group: "heating", platform: "number", unit: null },
    {
      key: "flow_temperature_day",
      group: "heating",
      platform: "number",
      unit: "°C",
    },
    { key: "quiet", group: "operation", platform: "select", unit: null },
    { key: "room_therm", group: "operation", platform: "switch", unit: null },
  ],
};

const COMPARISON: Comparison = {
  backup: BACKUP,
  same_device: true,
  differences: [],
  software: { backup: "366-02 G", current: "366-02 G" },
  rows: [
    {
      key: "quiet",
      group: "operation",
      platform: "select",
      unit: null,
      main: true,
      current: "on",
      backup: "off",
      status: "different",
      selected: false,
    },
    {
      key: "room_therm",
      group: "operation",
      platform: "switch",
      unit: null,
      main: false,
      current: true,
      backup: true,
      status: "same",
      selected: false,
    },
    {
      key: "heating_curve",
      group: "heating",
      platform: "number",
      unit: null,
      main: false,
      current: 0.65,
      backup: 0.55,
      status: "different",
      selected: true,
    },
    {
      key: "flow_temperature_day",
      group: "heating",
      platform: "number",
      unit: "°C",
      main: false,
      current: 40,
      backup: null,
      status: "absent",
      selected: false,
    },
  ],
};

const CHANGE: ChangeEntry = {
  id: 3,
  time: "2026-12-15T09:00:00+00:00",
  key: "heating_curve",
  old: 0.55,
  new: 0.65,
  source: "panel",
};

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function localized(hass: MockHass): HomeAssistant {
  const texts: Record<string, string> = {
    [`component.${DOMAIN}.entity.number.heating_curve.name`]: "Heizkurve",
    [`component.${DOMAIN}.entity.select.quiet.name`]: "Flüsterbetrieb",
    [`component.${DOMAIN}.entity.select.quiet.state.on`]: "An",
    [`component.${DOMAIN}.entity.select.quiet.state.off`]: "Aus",
  };
  hass.localize = (key: string) => texts[key] ?? "";
  hass.loadBackendTranslation = () => Promise.resolve(undefined);
  return hass;
}

async function show(answers: Record<string, unknown> = {}): Promise<{
  element: DaikinSettings;
  hass: MockHass;
  root: ShadowRoot;
  push: (type: string, message: unknown) => Promise<void>;
}> {
  const hass = mockHass([], answers, { language: "de" });
  localized(hass);
  const element = document.createElement("daikin-settings");
  element.hass = hass;
  document.body.appendChild(element);
  await settle();
  const push = async (type: string, message: unknown): Promise<void> => {
    for (const callback of hass.subscriptions[type] ?? []) callback(message);
    await element.updateComplete;
  };
  await push(BACKUPS, STATE);
  return { element, hass, root: element.shadowRoot!, push };
}

function click(root: ShadowRoot, selector: string): void {
  (root.querySelector(selector) as HTMLElement).click();
}

describe("settings helpers", () => {
  it("names backup files", () => {
    expect(backupFileName({ ...BACKUP, name: "Vor dem Umbau!" })).toBe(
      "daikin-settings-2026-12-15-vor-dem-umbau.json",
    );
    expect(backupFileName({ ...BACKUP, name: "äöü" })).toBe(
      "daikin-settings-2026-12-15.json",
    );
  });

  it("formats values", () => {
    const info = { key: "flow_temperature_day", unit: "°C" };
    expect(formatSetting(40.5, info, "de")).toBe("40,5 °C");
    expect(formatSetting(0.55, { key: "x", unit: null }, "en")).toBe("0.55");
    expect(formatSetting(true, info, "de")).toBe("an");
    expect(formatSetting(false, info, "en")).toBe("off");
    expect(formatSetting(null, info, "de")).toBe("–");
    expect(formatSetting("fast", { key: "quiet", unit: null }, "de")).toBe(
      "fast",
    );
    expect(formatSetting([1], info, "de")).toBe("[1]");
  });
});

describe("settings tab", () => {
  it("lists the backups and backs up", async () => {
    const { hass, root } = await show({
      [`${DOMAIN}/settings/backup/create`]: { ...BACKUP, id: "new" },
    });
    const rows = root.querySelectorAll("tr.backup");
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain("Winter");
    expect(rows[0]!.textContent).toContain("Manuell");
    expect(rows[0]!.textContent).toContain("RoCon 366-02 G");
    expect(rows[1]!.textContent).toContain("Vor Einspielen von „Winter“");
    const input = root.querySelector("input.name") as HTMLInputElement;
    input.value = "Sommer";
    input.dispatchEvent(new Event("input"));
    click(root, "button.create");
    await settle();
    expect(hass.calls.at(-1)).toEqual({
      type: `${DOMAIN}/settings/backup/create`,
      name: "Sommer",
    });
    expect(root.querySelector(".message")!.textContent).toContain(
      "Sicherung angelegt",
    );
  });

  it("names the settings that were not read in time", async () => {
    const { root } = await show({
      [`${DOMAIN}/settings/backup/create`]: {
        code: "read_timeout",
        message: "heating_curve,quiet",
      },
    });
    click(root, "button.create");
    await settle();
    const message = root.querySelector(".message.error")!.textContent!;
    expect(message).toContain("Heizkurve, Flüsterbetrieb");
    expect(message).toContain("Keine Sicherung angelegt");
  });

  it("explains other errors", async () => {
    const { root } = await show({
      [`${DOMAIN}/settings/backup/create`]: { code: "not_master" },
    });
    click(root, "button.create");
    await settle();
    expect(root.querySelector(".message.error")!.textContent).toContain(
      "nicht Master",
    );
    const { root: other } = await show({
      [`${DOMAIN}/settings/backup/create`]: { code: "strange" },
    });
    click(other, "button.create");
    await settle();
    expect(other.querySelector(".message.error")!.textContent).toContain(
      "nicht geklappt",
    );
  });

  it("imports a file", async () => {
    const { hass, root } = await show({
      [`${DOMAIN}/settings/backup/import`]: BACKUP,
    });
    const input = root.querySelector("input[type=file]") as HTMLInputElement;
    const file = new File(['{"a":1}'], "winter.json", {
      type: "application/json",
    });
    Object.defineProperty(input, "files", { value: [file] });
    input.dispatchEvent(new Event("change"));
    await settle();
    expect(hass.calls.at(-1)).toEqual({
      type: `${DOMAIN}/settings/backup/import`,
      name: "winter",
      content: '{"a":1}',
    });
    expect(root.querySelector(".message")!.textContent).toContain("übernommen");
  });

  it("downloads a backup", async () => {
    const { root } = await show({
      [`${DOMAIN}/settings/backup/get`]: { format: "x" },
    });
    const created = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:backup");
    const revoked = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined);
    const clicked = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    click(root, "tr.backup button.download");
    await settle();
    expect(created).toHaveBeenCalled();
    expect(clicked).toHaveBeenCalled();
    expect(revoked).toHaveBeenCalledWith("blob:backup");
  });

  it("renames and deletes a backup", async () => {
    const { hass, root } = await show({
      [`${DOMAIN}/settings/backup/rename`]: null,
      [`${DOMAIN}/settings/backup/delete`]: { code: "not_found" },
    });
    click(root, "tr.backup button.rename");
    await settle();
    const name = root.querySelector("input.new-name") as HTMLInputElement;
    name.value = "Neu";
    name.dispatchEvent(new Event("input"));
    click(root, "button.confirm");
    await settle();
    expect(hass.calls.at(-1)).toEqual({
      type: `${DOMAIN}/settings/backup/rename`,
      backup_id: BACKUP.id,
      name: "Neu",
    });
    click(root, "tr.backup button.delete");
    await settle();
    expect(root.querySelector("dialog.edit")!.textContent).toContain(
      "Sicherung „Winter“ löschen?",
    );
    click(root, "button.confirm");
    await settle();
    expect(hass.calls.at(-1)).toEqual({
      type: `${DOMAIN}/settings/backup/delete`,
      backup_id: BACKUP.id,
    });
    expect(root.querySelector(".message.error")!.textContent).toContain(
      "gibt es nicht mehr",
    );
  });

  it("compares and restores the chosen settings", async () => {
    const { hass, root, push } = await show({
      [`${DOMAIN}/settings/compare`]: COMPARISON,
    });
    click(root, "tr.backup button.compare");
    await settle();
    const dialog = root.querySelector("dialog.compare")!;
    // equal values are hidden until asked for
    expect(dialog.querySelector(".key-room_therm")).toBeNull();
    const curve = dialog.querySelector(".key-heating_curve")!;
    expect(curve.textContent).toContain("Heizkurve");
    expect(curve.textContent).toContain("0,65");
    expect(curve.textContent).toContain("0,55");
    const quiet = dialog.querySelector(".key-quiet")!;
    expect(quiet.textContent).toContain("An");
    expect(quiet.textContent).toContain("Aus");
    expect(
      (quiet.querySelector("input") as HTMLInputElement).checked,
    ).toBeFalsy();
    expect(
      dialog.querySelector(".key-flow_temperature_day")!.textContent,
    ).toContain("fehlt in der Sicherung");
    expect(dialog.querySelector(".writes")!.textContent).toContain(
      "Schreibvorgänge: 1",
    );

    // all of a group, then one less
    const all = dialog.querySelector(
      ".group-operation input.all",
    ) as HTMLInputElement;
    all.checked = true;
    all.dispatchEvent(new Event("change"));
    await settle();
    expect(dialog.querySelector(".writes")!.textContent).toContain("2");
    const box = dialog.querySelector(".key-quiet input") as HTMLInputElement;
    box.checked = false;
    box.dispatchEvent(new Event("change"));
    await settle();
    expect(dialog.querySelector(".writes")!.textContent).toContain("1");

    const same = dialog.querySelector(".show-same input") as HTMLInputElement;
    same.checked = true;
    same.dispatchEvent(new Event("change"));
    await settle();
    expect(dialog.querySelector(".key-room_therm")!.textContent).toContain(
      "an",
    );

    click(root, "button.apply");
    await settle();
    expect(hass.subscribed.at(-1)).toEqual({
      type: APPLY,
      backup_id: BACKUP.id,
      keys: ["heating_curve"],
    });
    await push(APPLY, {
      key: "heating_curve",
      result: "rejected",
      actual: 0.65,
    });
    expect(
      dialog.querySelector(".key-heating_curve .result")!.textContent,
    ).toBe("abgelehnt (0,65)");
    await push(APPLY, { done: true, before: BACKUP });
    expect(dialog.querySelector(".applied")!.textContent).toContain(
      "1 Werte nicht übernommen",
    );
    expect(dialog.querySelector("button.apply")).toBeNull();
  });

  it("reports a successful restore and errors", async () => {
    const { root, push } = await show({
      [`${DOMAIN}/settings/compare`]: COMPARISON,
    });
    click(root, "tr.backup button.compare");
    await settle();
    click(root, "button.apply");
    await settle();
    await push(APPLY, { key: "heating_curve", result: "ok" });
    expect(root.querySelector(".key-heating_curve .result")!.textContent).toBe(
      "✓",
    );
    await push(APPLY, { done: true, before: BACKUP });
    expect(root.querySelector(".applied")!.textContent).toContain(
      "Eingespielt.",
    );

    click(root, "tr.backup button.compare");
    await settle();
    click(root, "button.apply");
    await settle();
    await push(APPLY, { error: "read_timeout", missing: ["heating_curve"] });
    expect(root.querySelector(".applied")!.textContent).toContain("Heizkurve");
  });

  it("compares a backup of another heat pump without restoring", async () => {
    const { root } = await show({
      [`${DOMAIN}/settings/compare`]: {
        ...COMPARISON,
        same_device: false,
        differences: [
          { what: "indoor_unit", backup: "516", current: "308" },
          { what: "option_outdoor_unit", backup: null, current: "RRLQ006CAV3" },
        ],
        software: { backup: "365-01 F", current: "366-02 G" },
      },
    });
    click(root, "tr.backup button.compare");
    await settle();
    const dialog = root.querySelector("dialog.compare")!;
    const warning = dialog.querySelector(".other-device")!.textContent!;
    expect(warning).toContain("anderen Anlage");
    expect(warning).toContain("Innengerät (RoCon)");
    expect(warning).toContain("516 ≠");
    expect(dialog.querySelector(".software")!.textContent).toContain(
      "365-01 F",
    );
    expect(dialog.querySelector("button.apply")).toBeNull();
    expect(
      (dialog.querySelector(".key-heating_curve input") as HTMLInputElement)
        .disabled,
    ).toBe(true);
  });

  it("shows compare errors and no differences", async () => {
    const { root } = await show({
      [`${DOMAIN}/settings/compare`]: {
        code: "read_timeout",
        message: "quiet",
      },
    });
    click(root, "tr.backup button.compare");
    await settle();
    expect(root.querySelector("dialog.compare .error")!.textContent).toContain(
      "Flüsterbetrieb",
    );
    const { root: same } = await show({
      [`${DOMAIN}/settings/compare`]: {
        ...COMPARISON,
        rows: [COMPARISON.rows[1]],
      },
    });
    click(same, "tr.backup button.compare");
    await settle();
    expect(same.querySelector(".no-differences")).not.toBeNull();
  });

  it("locks backing up without the master", async () => {
    const { root, push } = await show();
    await push(BACKUPS, { ...STATE, master: false, backups: [] });
    expect(root.querySelector(".not-master")).not.toBeNull();
    expect(
      (root.querySelector("button.create") as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(root.querySelector(".empty")).not.toBeNull();
    await push(BACKUPS, { ...STATE, can: false });
    expect(root.querySelector(".no-can")).not.toBeNull();
  });

  it("explains a missing integration", async () => {
    const hass = mockHass([], {}, { language: "en" });
    hass.connection.subscribeMessage = () =>
      Promise.reject(new Error("not_loaded"));
    const element = document.createElement("daikin-settings");
    element.hass = hass;
    document.body.appendChild(element);
    await settle();
    await element.updateComplete;
    expect(
      element.shadowRoot!.querySelector(".unavailable")!.textContent,
    ).toContain("not available");
  });

  it("shows the changes with their source and loads older ones", async () => {
    const { hass, root, push } = await show({
      [`${DOMAIN}/settings/changes`]: {
        entries: [{ ...CHANGE, id: 1, source: "offline" }],
        more: false,
      },
    });
    expect(root.querySelector(".no-changes")).not.toBeNull();
    hass.states["automation.flow"] = {
      entity_id: "automation.flow",
      state: "on",
      attributes: { friendly_name: "Vorlauf senken" },
    };
    await push(CHANGES, {
      entries: [
        CHANGE,
        {
          ...CHANGE,
          id: 2,
          source: "home_assistant",
          user_id: "u1",
        },
        { ...CHANGE, id: 4, source: "home_assistant", by: "automation.flow" },
        { ...CHANGE, id: 5, source: "home_assistant" },
        { ...CHANGE, id: 6, source: "integration", reason: "defrost" },
        { ...CHANGE, id: 7, source: "integration" },
        {
          ...CHANGE,
          id: 8,
          source: "backup",
          backup: "Winter",
          user_id: "u1",
        },
        { ...CHANGE, id: 9, source: "backup", backup: "Winter" },
        {
          ...CHANGE,
          id: 10,
          source: "unknown",
          key: "room_therm",
          old: false,
          new: true,
        },
      ],
      more: true,
      users: { u1: "Anna" },
    });
    const rows = [...root.querySelectorAll("tr.change")].map((row) =>
      row.textContent!.replace(/\s+/g, " "),
    );
    expect(rows[0]).toContain("Heizkurve");
    expect(rows[0]).toContain("0,55 → 0,65");
    expect(rows[0]).toContain("Bedienteil");
    expect(rows[1]).toContain("Home Assistant: Anna");
    expect(rows[2]).toContain("Home Assistant: Vorlauf senken");
    expect(rows[3]).toContain("Home Assistant");
    expect(rows[4]).toContain("Abtauoptimierung");
    expect(rows[5]).toContain("Integration");
    expect(rows[6]).toContain("Sicherung „Winter“ (Anna)");
    expect(rows[7]).toContain("Sicherung „Winter“");
    expect(rows[8]).toContain("aus → an");
    expect(rows[8]).toContain("Unbekannt");

    await push(CHANGES, { new: { ...CHANGE, id: 11 } });
    expect(root.querySelectorAll("tr.change")).toHaveLength(10);

    click(root, "button.older");
    await settle();
    expect(hass.calls.at(-1)).toEqual({
      type: `${DOMAIN}/settings/changes`,
      before: 10,
      limit: 50,
    });
    expect(root.querySelectorAll("tr.change")).toHaveLength(11);
    expect(root.querySelector("button.older")).toBeNull();
  });

  it("filters the changes", async () => {
    const { hass, root, push } = await show({
      [`${DOMAIN}/settings/changes`]: { entries: [], more: false },
    });
    const key = root.querySelector("select.filter-key") as HTMLSelectElement;
    key.value = "heating_curve";
    key.dispatchEvent(new Event("change"));
    const source = root.querySelector(
      "select.filter-source",
    ) as HTMLSelectElement;
    source.value = "panel";
    source.dispatchEvent(new Event("change"));
    await settle();
    expect(hass.subscribed.at(-1)).toEqual({
      type: CHANGES,
      limit: 50,
      keys: ["heating_curve"],
      sources: ["panel"],
    });
    await push(CHANGES, { entries: [CHANGE], more: true, users: {} });
    click(root, "button.older");
    await settle();
    expect(hass.calls.at(-1)).toEqual({
      type: `${DOMAIN}/settings/changes`,
      before: 3,
      limit: 50,
      keys: ["heating_curve"],
      sources: ["panel"],
    });
  });
});

describe("settings tab in the panel", () => {
  async function panel(admin: boolean): Promise<ShadowRoot> {
    localStorage.setItem("daikin-heat-pump-panel-tab", "settings");
    const hass = mockHass([], {}, { language: "de", admin });
    const element = document.createElement(
      "daikin-heat-pump-panel",
    ) as DaikinHeatPumpPanel;
    element.hass = hass;
    document.body.appendChild(element);
    await settle();
    return element.shadowRoot!;
  }

  it("shows the tab to admins", async () => {
    const root = await panel(true);
    const tabs = [...root.querySelectorAll(".tab")].map((tab) =>
      tab.textContent!.trim(),
    );
    expect(tabs).toContain("Einstellungen");
    expect(root.querySelector("daikin-settings")).not.toBeNull();
  });

  it("hides the tab from other users", async () => {
    const root = await panel(false);
    const tabs = [...root.querySelectorAll(".tab")].map((tab) =>
      tab.textContent!.trim(),
    );
    expect(tabs).not.toContain("Einstellungen");
    expect(root.querySelector("daikin-settings")).toBeNull();
    expect(root.querySelector("daikin-heat-pump-view")).not.toBeNull();
    localStorage.clear();
  });
});
