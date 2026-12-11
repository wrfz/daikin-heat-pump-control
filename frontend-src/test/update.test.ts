import { render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";

import { isOutdated, moduleVersion, updateNotice } from "../src/update";

const URL_V1 =
  "https://ha.local/daikin_heat_pump_control/frontend/daikin-heat-pump.js?v=2026.12.16-aaa";

describe("update notice", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads the version of the module from its URL", () => {
    expect(moduleVersion(URL_V1)).toBe("2026.12.16-aaa");
    expect(moduleVersion("https://ha.local/daikin-heat-pump.js")).toBeNull();
    expect(moduleVersion("not a url")).toBeNull();
  });

  it("is outdated only when both versions are known and differ", () => {
    expect(isOutdated("2026.12.17-bbb", "2026.12.16-aaa")).toBe(true);
    expect(isOutdated("2026.12.16-aaa", "2026.12.16-aaa")).toBe(false);
    // older integration without the field, development build without a query
    expect(isOutdated(undefined, "2026.12.16-aaa")).toBe(false);
    expect(isOutdated(null, "2026.12.16-aaa")).toBe(false);
    expect(isOutdated("2026.12.17-bbb", null)).toBe(false);
  });

  it("shows a notice whose button reloads the page", () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { reload });
    const host = document.createElement("div");
    render(updateNotice("de", "2026.12.17-bbb", "2026.12.16-aaa"), host);
    const notice = host.querySelector(".update-notice");
    expect(notice?.textContent).toContain(
      "Daikin Heat Pump Control wurde aktualisiert",
    );
    host.querySelector("button")!.click();
    expect(reload).toHaveBeenCalledOnce();
    const same = document.createElement("div");
    render(updateNotice("de", "2026.12.16-aaa", "2026.12.16-aaa"), same);
    expect(same.querySelector(".update-notice")).toBeNull();
  });
});
