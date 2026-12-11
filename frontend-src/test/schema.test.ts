import { describe, expect, it } from "vitest";

import { localize } from "../src/localize";
import { Schema } from "../src/schema";
import { GROUPS, VALUES } from "../src/values";
import type { HassEntity } from "../src/types";
import {
  LAYOUT_NAMES,
  dashboard,
  entity,
  layoutSource,
  mockHass,
} from "./helpers";

const parse = (name: string): Document =>
  new DOMParser().parseFromString(layoutSource(name), "image/svg+xml");

const byId = (schema: Schema, id: string): SVGElement =>
  schema.svg.querySelector(`[id="${id}"]`) as SVGElement;

const hidden = (element: Element | null): boolean =>
  (element as SVGElement | null)?.style.display === "none";

describe.each(LAYOUT_NAMES)("layout %s", (name) => {
  const doc = parse(name);

  it("marks every shown value and has every group", () => {
    const values = [...doc.querySelectorAll("[data-value]")].map((e) =>
      e.getAttribute("data-value"),
    );
    expect(new Set(values)).toEqual(new Set(Object.keys(VALUES)));
    expect(values.length).toBe(new Set(values).size);
    for (const group of GROUPS) {
      expect(doc.querySelector(`[id="${group.id}"]`), group.id).not.toBeNull();
    }
  });

  it("has a text for every label", () => {
    for (const label of doc.querySelectorAll("[data-label]")) {
      const key = `label.${label.getAttribute("data-label")}`;
      expect(localize("en", key), key).not.toBe(key);
    }
  });
});

describe("info and row texts", () => {
  it("exist for the info box and the rows of word boxes", () => {
    const info = GROUPS.find((g) => g.info)!;
    const rows = [
      ...parse("light").querySelectorAll(`[id="${info.id}"] [data-value]`),
    ];
    for (const row of rows) {
      const value = row.getAttribute("data-value") ?? "";
      // buttons show their action text instead of a name and a value
      const key = VALUES[value]?.press ? `action.${value}` : `info.${value}`;
      for (const lang of ["de", "en", "fr", "it"])
        expect(localize(lang, key), key).not.toBe(key);
    }
    const named = parse("light").querySelectorAll("[data-words] [data-value]");
    expect(named.length).toBeGreaterThan(0);
    for (const row of named) {
      for (const name of ["data-value", "data-value-reversed"]) {
        const id = row.getAttribute(name);
        if (!id) continue;
        for (const lang of ["de", "en", "fr", "it"])
          expect(localize(lang, `row.${id}`), id).not.toBe(`row.${id}`);
      }
    }
  });
});

const STATES: HassEntity[] = [
  entity("sensor.tv", "31.25", { unit_of_measurement: "°C" }),
  entity("sensor.tr", "27", { unit_of_measurement: "°C" }),
  entity("sensor.tr_uart", "27.4", { unit_of_measurement: "°C" }),
  entity("sensor.error", "no_error"),
  entity("sensor.diagnosis", "ok"),
  entity("select.mode", "heating"),
  entity("sensor.power", "4.2", { unit_of_measurement: "kW" }),
  entity("sensor.sub", "unknown", { unit_of_measurement: "K" }),
  entity("sensor.liquid", "30", { unit_of_measurement: "°C" }),
  entity("binary_sensor.compressor", "on"),
  entity("binary_sensor.pump", "off"),
  entity("sensor.valve", "heating"),
  entity("sensor.fan", "600", { unit_of_measurement: "RPM" }),
  entity("sensor.mixer", "25", { unit_of_measurement: "%" }),
];

const ENTITIES = {
  tv: "sensor.tv",
  tr: "sensor.tr",
  tr_uart: "sensor.tr_uart",
  error_code: "sensor.error",
  system_diagnosis: "sensor.diagnosis",
  room_thermostat: "switch.room_therm",
  operating_mode: "select.mode",
  thermal_power: "sensor.power",
  subcooling: "sensor.sub",
  liquid_temperature: "sensor.liquid",
  compressor_running: "binary_sensor.compressor",
  pump_running: "binary_sensor.pump",
  four_way_valve: "sensor.valve",
  fan_speed: "sensor.fan",
  dhw_mixer_position: "sensor.mixer",
};

function render(
  states: HassEntity[] = STATES,
  info = ["thermal_power", "error_code", "operating_mode"],
  appearance = {},
) {
  const schema = new Schema(layoutSource("light"), appearance, "de");
  const hass = mockHass(states, {}, { language: "de" });
  schema.update(hass, dashboard(ENTITIES, info));
  return schema;
}

describe("schema", () => {
  it("shows values with label, decimals and unit", () => {
    const schema = render();
    const text = byId(schema, "flow_can_value_text");
    expect(text.textContent).toBe("31,3 °C");
    expect(text.getAttribute("data-entity")).toBe("sensor.tv");
    expect(text.getAttribute("data-state")).toBe("normal");
    // Aligned at the decimal separator of the box.
    expect(text.children).toHaveLength(2);
    expect(text.children[1]!.textContent).toBe(",3 °C");
    const labels = [...byId(schema, "Vorlauf").querySelectorAll("text")].map(
      (t) => t.textContent,
    );
    expect(labels).toContain("Vorlauf");
  });

  it("shows the UART reading below the CAN reading", () => {
    const schema = render();
    expect(byId(schema, "return_flow_can_value_text").textContent).toBe(
      "27,0 °C",
    );
    const uart = byId(schema, "return_flow_uart_value_text");
    expect(uart.textContent).toBe("27,4 °C");
    expect(uart.getAttribute("data-entity")).toBe("sensor.tr_uart");
    expect(hidden(byId(schema, "return_flow_uart_value"))).toBe(false);
  });

  it("names the bus of each row; without it the values take the middle", () => {
    const schema = new Schema(layoutSource("light"), {}, "de");
    const hass = mockHass(STATES, {}, { language: "de" });
    const decimal = () =>
      Number(
        byId(schema, "return_flow_can_value_text").children[0]!.getAttribute(
          "x",
        ),
      );
    const buses = { tr: "can", tr_uart: "uart", tv: "can", tv_uart: "uart" };
    schema.update(hass, { ...dashboard(ENTITIES), buses });
    const first = byId(schema, "return_flow_can_value_tag");
    const second = byId(schema, "return_flow_uart_value_tag");
    expect(first.textContent).toBe("CAN");
    expect(second.textContent).toBe("UART");
    expect(hidden(first)).toBe(false);
    expect(Number(first.getAttribute("font-size"))).toBeCloseTo(35 / 2);
    // on the baseline of the value: lower by half the difference of the x-heights
    const value = byId(schema, "return_flow_can_value_text");
    expect(
      Number(first.getAttribute("y")) - Number(value.getAttribute("y")),
    ).toBeCloseTo(((56 - 35 / 2) * 0.528) / 2, 1);
    // left of the value
    expect(Number(first.getAttribute("x"))).toBeLessThan(decimal());
    const withTag = decimal();
    // the row of Tv without a second value has no tag
    expect(hidden(byId(schema, "flow_uart_value_tag"))).toBe(true);
    expect(hidden(byId(schema, "flow_can_value_tag"))).toBe(false);

    // UART as source: UART above, CAN below
    schema.update(hass, {
      ...dashboard(ENTITIES),
      buses: { tr: "uart", tr_uart: "can" },
    });
    expect(first.textContent).toBe("UART");
    expect(second.textContent).toBe("CAN");

    // with one bus there are no tags: the values move left into the tag column
    schema.update(hass, dashboard(ENTITIES));
    expect(hidden(first)).toBe(true);
    expect(decimal()).toBeLessThan(withTag);
  });

  it("hides rows and boxes without a value", () => {
    const schema = render();
    expect(hidden(byId(schema, "flow_uart_value"))).toBe(true);
    expect(hidden(byId(schema, "TA2"))).toBe(true);
    for (const leader of schema.svg.querySelectorAll('path[data-box="EEV"]')) {
      expect(hidden(leader)).toBe(true);
    }
    expect(hidden(byId(schema, "Vorlauf"))).toBe(false);
  });

  it("shrinks a box to its rows and moves its leaders", () => {
    const schema = render();
    const frame = byId(schema, "Vorlauf_rect");
    expect(Number(frame.getAttribute("height"))).toBeCloseTo(160.42);
    const leader = schema.svg.querySelector('path[data-box="Vorlauf"]')!;
    const before = parse("light").querySelector('path[data-box="Vorlauf"]')!;
    const y = (path: Element) =>
      Number(path.getAttribute("d")!.split(/[ L]/)[1]);
    expect(y(leader)).toBeLessThan(y(before));
    expect(leader.getAttribute("d")!.endsWith("L897 619")).toBe(true);
  });

  it("names the values of a word box and shows unknown ones as dashes", () => {
    const schema = render();
    const text = byId(schema, "subcooling_value_text");
    expect(text.textContent).toBe("---");
    expect(text.getAttribute("data-state")).toBe("normal");
    expect(byId(schema, "subcooling_value_word").textContent).toBe(
      "Unterkühlung",
    );
    // without a decimal separator the text starts at the decimal column
    expect(text.getAttribute("text-anchor")).toBe("start");
    expect(text.getAttribute("x")).toBe(
      byId(schema, "Kondensat").getAttribute("data-sep"),
    );
    const liquid = byId(schema, "kondensat_value_text");
    expect(liquid.children).toHaveLength(2);
  });

  it("orders the info box and marks errors", () => {
    let schema = render();
    const rowY = (id: string) => Number(byId(schema, id).getAttribute("y"));
    expect(rowY("therm_leistung_value")).toBeLessThan(rowY("fehlercode_value"));
    expect(rowY("fehlercode_value")).toBeLessThan(rowY("betriebsmodus_value"));
    expect(byId(schema, "fehlercode_value_text").textContent).toBe(
      "Fehlercode: «no_error»",
    );
    expect(
      byId(schema, "fehlercode_value_text").getAttribute("data-state"),
    ).toBe("normal");
    expect(hidden(byId(schema, "betriebsart_value"))).toBe(true);

    const failing = STATES.map((s) =>
      s.entity_id === "sensor.error" ? entity("sensor.error", "e9001") : s,
    );
    schema = render(failing);
    expect(
      byId(schema, "fehlercode_value_text").getAttribute("data-state"),
    ).toBe("error");
    schema = render(STATES, []);
    expect(hidden(byId(schema, "Info"))).toBe(true);
  });

  it("shows the room thermostat as a row of the info box", () => {
    const schema = render(
      [...STATES, entity("switch.room_therm", "on")],
      ["mode_of_operating", "room_thermostat"],
    );
    // on/off in the language of the dashboard
    expect(byId(schema, "raumthermostat_value_text").textContent).toBe(
      "Raumthermostat: An",
    );
    expect(hidden(byId(schema, "raumthermostat_value"))).toBe(false);
    expect(
      hidden(byId(render(STATES, ["room_thermostat"]), "raumthermostat_value")),
    ).toBe(true);
  });

  it("shows error code and diagnosis in one row, a finding in red", () => {
    const info = ["error_code", "system_diagnosis", "operating_mode"];
    let schema = render(STATES, info);
    const row = (id: string) => byId(schema, `${id}_text`);
    const status = row("fehlercode_value");
    expect(status.textContent).toBe("Status: «no_error» / «ok»");
    // the second row is not shown; each value opens its own more-info
    expect(hidden(byId(schema, "anlagendiagnose_value"))).toBe(true);
    const [code, diagnosis] = [...status.querySelectorAll("tspan")];
    expect(code!.getAttribute("data-entity")).toBe("sensor.error");
    expect(diagnosis!.getAttribute("data-entity")).toBe("sensor.diagnosis");
    expect(status.hasAttribute("data-entity")).toBe(false);
    expect(diagnosis!.getAttribute("data-state")).toBe("normal");
    const finding = STATES.map((s) =>
      s.entity_id === "sensor.diagnosis"
        ? entity("sensor.diagnosis", "missing_flow")
        : s,
    );
    schema = render(finding, info);
    const spans = [...row("fehlercode_value").querySelectorAll("tspan")];
    expect(spans[1]!.getAttribute("data-state")).toBe("error");
    expect(spans[1]!.getAttribute("fill")).toBe("red");
    expect(spans[0]!.getAttribute("data-state")).toBe("normal");
    // only one of the pair chosen: its own row and label
    schema = render(STATES, ["system_diagnosis"]);
    expect(row("anlagendiagnose_value").textContent).toBe("Diagnose: «ok»");
    expect(hidden(byId(schema, "fehlercode_value"))).toBe(true);
  });

  it("cuts a row of the info box that is too long with an ellipsis", () => {
    // 20 units per character: the row has room for about 23 characters
    // the measuring method of the test DOM, which reports no width
    const sample = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "text",
    );
    let proto = Object.getPrototypeOf(sample) as Record<string, unknown>;
    while (!Object.hasOwn(proto, "getComputedTextLength"))
      proto = Object.getPrototypeOf(proto) as Record<string, unknown>;
    const measure = proto.getComputedTextLength;
    proto.getComputedTextLength = function (this: Element) {
      return (this.textContent ?? "").length * 20;
    };
    try {
      const long = STATES.map((s) =>
        s.entity_id === "sensor.error"
          ? entity("sensor.error", "e8005_water_pressure_too_low")
          : s,
      );
      const schema = render(long, ["error_code", "operating_mode"]);
      const code = byId(schema, "fehlercode_value_text");
      expect(code.textContent!.endsWith("…")).toBe(true);
      expect(code.textContent!.length * 20).toBeLessThanOrEqual(486.49 - 24.79);
      // a short value stays whole
      expect(byId(schema, "betriebsmodus_value_text").textContent).not.toMatch(
        /…/,
      );
    } finally {
      proto.getComputedTextLength = measure;
    }
  });

  it("shows a unit both values of a pair share once", () => {
    const power = [
      ...STATES,
      entity("sensor.el", "1.4", { unit_of_measurement: "kW" }),
    ];
    const schema = new Schema(layoutSource("light"), {}, "de");
    const hass = mockHass(power, {}, { language: "de" });
    schema.update(
      hass,
      dashboard({ ...ENTITIES, electric_power: "sensor.el" }, [
        "electric_power",
        "thermal_power",
      ]),
    );
    const text = byId(schema, "therm_leistung_value_text");
    expect(text.textContent).toMatch(/^Leistung: .+ \/ 1,4 kW$/);
    expect(text.textContent).not.toMatch(/kW \//);
    expect(hidden(byId(schema, "el_power_value"))).toBe(true);
  });

  it("shows powers in kW whatever unit the entity has", () => {
    const power = [
      ...STATES.filter((state) => state.entity_id !== "sensor.power"),
      entity("sensor.power", "2070", { unit_of_measurement: "W" }),
      entity("sensor.el", "556", { unit_of_measurement: "W" }),
    ];
    const schema = new Schema(layoutSource("light"), {}, "de");
    const hass = mockHass(power, {}, { language: "de" });
    schema.update(
      hass,
      dashboard(
        {
          ...ENTITIES,
          thermal_power_raw: "sensor.power",
          electric_power: "sensor.el",
        },
        ["thermal_power", "electric_power"],
      ),
    );
    expect(byId(schema, "therm_leistung_value_text").textContent).toBe(
      "Leistung: 2,1 / 0,6 kW",
    );
  });

  it("shows the COP entity, the EER while cooling and the waiting time", () => {
    const cop = (
      state: string,
      attributes: Record<string, unknown> = {},
      mode = "heating",
    ) => {
      const schema = new Schema(layoutSource("light"), {}, "de");
      schema.update(
        mockHass(
          [
            ...STATES,
            entity("sensor.cop", state, attributes),
            entity("sensor.eer", "4.1"),
            entity("sensor.operation", mode),
          ],
          {},
          { language: "de" },
        ),
        dashboard(
          {
            ...ENTITIES,
            cop: "sensor.cop",
            eer: "sensor.eer",
            mode_of_operating: "sensor.operation",
          },
          ["cop"],
        ),
      );
      return byId(schema, "cop_value_text");
    };
    // only the smoothed COP: shown marked with "~"
    const text = cop("3.46");
    expect(text.textContent).toBe("COP: ~3,5");
    expect(text.getAttribute("data-entity")).toBe("sensor.cop");
    expect(cop("unknown").textContent).toBe("COP: ---");
    const at = new Date(Date.now() + 7.5 * 60000).toISOString();
    expect(cop("unknown", { valid_at: at }).textContent).toBe(
      "COP: --- · 8 min",
    );
    const eer = cop("unknown", {}, "cooling");
    expect(eer.textContent).toBe("EER: ~4,1");
    expect(eer.getAttribute("data-entity")).toBe("sensor.eer");
    // without a COP entity there is no row
    const schema = new Schema(layoutSource("light"), {}, "de");
    schema.update(
      mockHass(STATES, {}, { language: "de" }),
      dashboard(ENTITIES, ["thermal_power", "cop"]),
    );
    expect(hidden(byId(schema, "cop_value"))).toBe(true);
  });

  it("shows the instant values and opens the smoothed ones", () => {
    const base = [
      ...STATES,
      entity("sensor.spread", "3.5", { unit_of_measurement: "K" }),
      entity("sensor.cop", "3.7"),
    ];
    const smoothed = {
      ...ENTITIES,
      temperature_spread: "sensor.spread",
      cop: "sensor.cop",
    };
    const render = (states: HassEntity[], entities: Record<string, string>) => {
      const schema = new Schema(layoutSource("light"), {}, "de");
      schema.update(
        mockHass(states, {}, { language: "de" }),
        dashboard(entities, ["thermal_power", "electric_power", "cop"]),
      );
      const power = byId(schema, "therm_leistung_value_text");
      return {
        spread: byId(schema, "spread_value_text").textContent,
        spreadOpens: byId(schema, "spread_value_text").getAttribute(
          "data-entity",
        ),
        power: power.textContent,
        powerOpens: [...power.querySelectorAll("tspan")].map((t) =>
          t.getAttribute("data-entity"),
        ),
        cop: byId(schema, "cop_value_text").textContent,
        copOpens: byId(schema, "cop_value_text").getAttribute("data-entity"),
      };
    };
    // instant values shown, a click opens the smoothed ones
    expect(
      render(
        [
          ...base,
          entity("sensor.power_raw", "4.0", { unit_of_measurement: "kW" }),
          entity("sensor.spread_raw", "3.6", { unit_of_measurement: "K" }),
          entity("sensor.cop_raw", "3.9"),
          entity("sensor.electric", "1.0", { unit_of_measurement: "kW" }),
        ],
        {
          ...smoothed,
          thermal_power_raw: "sensor.power_raw",
          temperature_spread_raw: "sensor.spread_raw",
          cop_raw: "sensor.cop_raw",
          electric_power: "sensor.electric",
        },
      ),
    ).toEqual({
      spread: "3,6 K",
      spreadOpens: "sensor.spread",
      power: "Leistung: 4,0 / 1,0 kW",
      powerOpens: ["sensor.power", "sensor.electric"],
      cop: "COP: 3,9",
      copOpens: "sensor.cop",
    });
    // without the instant entities: the smoothed values, marked with "~"
    expect(render(base, smoothed)).toMatchObject({
      spread: "~3,5 K",
      spreadOpens: "sensor.spread",
      cop: "COP: ~3,7",
      copOpens: "sensor.cop",
    });
    // the box has no second row any more
    expect(
      parse("light").querySelector('[id="spread_second_value"]'),
    ).toBeNull();
  });

  it("drives animations and colours", () => {
    const schema = render();
    expect(byId(schema, "compressor-symbol").getAttribute("data-state")).toBe(
      "on",
    );
    expect(byId(schema, "pump-symbol").getAttribute("data-state")).toBe("off");
    expect(byId(schema, "fan").getAttribute("data-state")).toBe("on");
    expect(byId(schema, "fw-heat").getAttribute("data-state")).toBe("on");
    expect(byId(schema, "fw-cool").getAttribute("data-state")).toBe("off");
    expect(byId(schema, "eev-symbol").getAttribute("data-state")).toBe(
      "unknown",
    );
    expect(schema.svg.style.getPropertyValue("--k-vorlauf")).toBe("0.450");
    expect(schema.svg.style.getPropertyValue("--k-fan")).toBe("0.600");
    expect(schema.svg.style.getPropertyValue("--k-hotgas")).toBe("");
    expect(byId(schema, "dhw-flap").getAttribute("transform")).toMatch(
      /^rotate\(24 /,
    );
    expect(byId(schema, "dhw-open-arrows").style.opacity).toBe("0.25");
    expect(byId(schema, "compressor-symbol").getAttribute("data-entity")).toBe(
      "binary_sensor.compressor",
    );
    expect(byId(schema, "eev-symbol").hasAttribute("data-entity")).toBe(false);
  });

  it("shows one fan or two by the count of the outdoor unit", () => {
    for (const [state, expected] of [
      [undefined, "unknown"],
      ["unknown", "unknown"],
      ["1.0", "off"],
      ["2.0", "on"],
      ["3", "on"],
    ] as const) {
      const schema = new Schema(layoutSource("light"), {}, "de");
      const states = state ? [...STATES, entity("sensor.fans", state)] : STATES;
      schema.update(
        mockHass(states, {}, { language: "de" }),
        dashboard({ ...ENTITIES, outdoor_fans: "sensor.fans" }, []),
      );
      expect(byId(schema, "fans-two").getAttribute("data-state")).toBe(
        expected,
      );
    }
    // The line of the fan box follows the shown fans (the layout CSS picks it).
    const schema = render();
    for (const variant of ["fans-one", "fans-two"]) {
      const line = schema.svg.querySelector(
        `path.${variant}[data-box="Luefter"]`,
      );
      expect(line, variant).not.toBeNull();
      expect(hidden(line!)).toBe(false);
    }
  });

  it("runs the compressor by its speed", () => {
    for (const [state, expected] of [
      ["0.0", "off"],
      ["2400.0", "on"],
      ["unavailable", "unknown"],
    ] as const) {
      const schema = new Schema(layoutSource("light"), {}, "de");
      schema.update(
        mockHass(
          [...STATES, entity("sensor.speed", state)],
          {},
          {
            language: "de",
          },
        ),
        dashboard({ ...ENTITIES, compressor_running: "sensor.speed" }, []),
      );
      for (const id of ["compressor-symbol", "gas-flow", "fw-bridge"])
        expect(byId(schema, id).getAttribute("data-state"), id).toBe(expected);
    }
  });

  it("shows the hot water button as the last info row", () => {
    const show = (state: string) => {
      const schema = new Schema(layoutSource("light"), {}, "de");
      schema.update(
        mockHass(
          [...STATES, entity("button.dhw", state)],
          {},
          {
            language: "de",
          },
        ),
        dashboard({ ...ENTITIES, dhw_run: "button.dhw" }, [
          "thermal_power",
          "error_code",
        ]),
      );
      return schema;
    };
    // never pressed: the state of a button is "unknown"
    expect(
      byId(show("unknown"), "dhw_run_value_text").getAttribute("data-press"),
    ).toBe("button.dhw");
    let schema = show("2026-12-01T10:00:00+00:00");
    const text = byId(schema, "dhw_run_value_text");
    expect(text.textContent).toBe("Warmwasser bereiten");
    expect(text.getAttribute("data-state")).toBe("action");
    expect(text.getAttribute("data-press")).toBe("button.dhw");
    expect(text.getAttribute("data-action")).toBe("dhw_run");
    expect(text.hasAttribute("data-entity")).toBe(false);
    // its own framed box below "Speicher" and "Soll", not in the info box
    expect(byId(schema, "dhw_run_value").closest("g")?.id).toBe("dhw_run");
    expect(hidden(byId(schema, "dhw_run"))).toBe(false);

    schema = show("unavailable");
    const off = byId(schema, "dhw_run_value_text");
    expect(off.textContent).toBe("Warmwasser bereiten: n. v.");
    expect(off.getAttribute("data-state")).toBe("unavailable");
    expect(off.hasAttribute("data-press")).toBe(false);

    // Without the button (no CAN) there is no row.
    expect(hidden(byId(render(), "dhw_run_value"))).toBe(true);
  });

  it("applies the appearance", () => {
    const schema = render(STATES, [], {
      box: { fill: [1, 2, 3], border_opacity: 50 },
      text: { value_color: [9, 9, 9] },
      background: { color: [4, 5, 6], opacity: 30 },
    });
    expect(byId(schema, "Vorlauf_rect").getAttribute("fill")).toBe(
      "rgb(1,2,3)",
    );
    expect(byId(schema, "Vorlauf_rect").getAttribute("stroke")).toBe(
      "rgba(201,210,227,0.5)",
    );
    expect(byId(schema, "flow_can_value_text").getAttribute("fill")).toBe(
      "rgb(9,9,9)",
    );
    expect(schema.svg.style.getPropertyValue("--bg-color")).toBe("rgb(4,5,6)");
    expect(schema.svg.style.getPropertyValue("--bg-opacity")).toBe("0.3");
    const off = render(STATES, [], { background: { show: false } });
    expect(off.svg.getAttribute("data-bg")).toBe("off");
    expect(schema.svg.getAttribute("data-animations")).toBe("on");
    const still = render(STATES, [], { animations: false });
    expect(still.svg.getAttribute("data-animations")).toBe("off");
  });

  it("marks unavailable values", () => {
    const states = STATES.map((s) =>
      s.entity_id === "sensor.tv" ? entity("sensor.tv", "unavailable") : s,
    );
    const text = byId(render(states), "flow_can_value_text");
    expect(text.textContent).toBe("n. v.");
    expect(text.getAttribute("data-state")).toBe("unavailable");
    expect(text.hasAttribute("fill")).toBe(false);
  });

  it("moves the values of a circuit side to the other heat exchanger while reversed", () => {
    const sides = {
      condensing_temperature: "sensor.tc",
      refrigerant_high_pressure: "sensor.hp",
      evaporating_temperature: "sensor.te",
      refrigerant_low_pressure: "sensor.lp",
      evaporator_temperature: "sensor.exch",
      four_way_valve: "sensor.valve",
    };
    const show = (valve: string) => {
      const schema = new Schema(layoutSource("light"), {}, "de");
      const states = [
        entity("sensor.tc", "35", { unit_of_measurement: "°C" }),
        entity("sensor.hp", "unknown", { unit_of_measurement: "bar" }),
        entity("sensor.te", "-4", { unit_of_measurement: "°C" }),
        entity("sensor.lp", "6.6", { unit_of_measurement: "bar" }),
        entity("sensor.exch", "-2", { unit_of_measurement: "°C" }),
        entity("sensor.valve", valve),
      ];
      schema.update(
        mockHass(states, {}, { language: "de" }),
        dashboard(sides, []),
      );
      const text = (id: string) => {
        const element = byId(schema, `${id}_text`);
        const word = byId(schema, `${id}_word`);
        if (hidden(element)) {
          expect(hidden(word)).toBe(true);
          return null;
        }
        return `${word.textContent} ${element.textContent}`;
      };
      return {
        plate: [text("condensing_value"), text("high_pressure_value")],
        coil: [
          text("evaporator_value"),
          text("evaporating_value"),
          text("low_pressure_value"),
        ],
        plateBox: hidden(byId(schema, "Kondensation")),
      };
    };
    const heating = show("heating");
    // an unknown value of a circuit side is left out, not shown as dashes
    expect(heating.plate).toEqual(["Kondensation 35,0 °C", null]);
    expect(heating.coil).toEqual([
      "Wärmetauscher -2,0 °C",
      "Verdampfung -4,0 °C",
      "Niederdruck 6,6 bar",
    ]);
    const reversed = show("cooling");
    expect(reversed.plate).toEqual([
      "Verdampfung -4,0 °C",
      "Niederdruck 6,6 bar",
    ]);
    expect(reversed.coil).toEqual([
      "Wärmetauscher -2,0 °C",
      "Kondensation 35,0 °C",
      null,
    ]);
    expect(reversed.plateBox).toBe(false);
  });

  it("fits a word box to the shown rows", () => {
    // happy-dom does not lay out text: 10 per character
    let proto = Object.getPrototypeOf(
      document.createElementNS("http://www.w3.org/2000/svg", "text"),
    ) as { getComputedTextLength?: () => number } | null;
    while (proto && !Object.hasOwn(proto, "getComputedTextLength"))
      proto = Object.getPrototypeOf(proto) as typeof proto;
    if (!proto) throw new Error("no text measurement to replace");
    const original = proto.getComputedTextLength;
    proto.getComputedTextLength = function (this: SVGElement) {
      return (this.textContent ?? "").length * 10;
    };
    try {
      const layout = parse("light");
      const full = (id: string) =>
        Number(layout.querySelector(`[id="${id}"]`)!.getAttribute("width"));
      const schema = new Schema(layoutSource("light"), {}, "de");
      const states = [
        entity("sensor.exch", "-2", { unit_of_measurement: "°C" }),
        entity("sensor.hgc", "95", { unit_of_measurement: "°C" }),
      ];
      schema.update(
        mockHass(states, {}, { language: "de" }),
        dashboard(
          {
            evaporator_temperature: "sensor.exch",
            hot_gas_condenser: "sensor.hgc",
          },
          [],
        ),
      );
      const group = byId(schema, "Verdampfer");
      const margin = Number(group.getAttribute("data-words"));
      const gap = Number(group.getAttribute("data-word-gap"));
      // "Wärmetauscher", "-2" and ",0 °C"
      const width = Math.ceil(margin + 130 + gap + 20 + 50 + margin);
      const rect = byId(schema, "evaporator_value");
      expect(Number(rect.getAttribute("width"))).toBe(width);
      expect(width).toBeLessThan(full("evaporator_value"));
      expect(Number(rect.getAttribute("x"))).toBe(0);
      expect(
        byId(schema, "evaporator_value_text").children[0]!.getAttribute("x"),
      ).toBe(String(margin + 130 + gap + 20));
      // anchored right: the right edge stays
      const hot = byId(schema, "hot_gas_condenser_value");
      const right =
        Number(hot.getAttribute("x")) + Number(hot.getAttribute("width"));
      expect(right).toBeCloseTo(full("hot_gas_condenser_value"));
      expect(Number(hot.getAttribute("x"))).toBeGreaterThan(0);
    } finally {
      proto.getComputedTextLength = original;
    }
  });

  it("shows the defrosts of today in the evaporator", () => {
    const show = (state?: string) => {
      const schema = new Schema(layoutSource("light"), {}, "de");
      const states = state ? [entity("sensor.today", state)] : [];
      schema.update(
        mockHass(states, {}, { language: "de" }),
        dashboard({ defrost_count_today: "sensor.today" }, []),
      );
      return schema;
    };
    for (const state of [undefined, "unknown", "unavailable"])
      expect(hidden(byId(show(state), "defrost-badge")), state).toBe(true);
    const one = show("3");
    expect(hidden(byId(one, "defrost-badge"))).toBe(false);
    expect(byId(one, "defrost-badge-text").textContent).toBe("3");
    // a click opens the more-info of the entity
    expect(byId(one, "defrost-badge").getAttribute("data-entity")).toBe(
      "sensor.today",
    );
    // flake and number stay centred on the evaporator
    const left = (schema: Schema) =>
      /translate\(([\d.]+) /.exec(
        byId(schema, "defrost-badge-flake").getAttribute("transform") ?? "",
      )![1];
    const two = show("12");
    expect(byId(two, "defrost-badge-text").textContent).toBe("12");
    expect(Number(left(two))).toBeLessThan(Number(left(one)));
    expect(Number(left(one)) + (23 + 11.2) / 2).toBeCloseTo(196);
    // only in the modes heating and automatic
    const inMode = (mode: string) => {
      const schema = new Schema(layoutSource("light"), {}, "de");
      schema.update(
        mockHass(
          [entity("sensor.today", "3"), entity("select.mode", mode)],
          {},
          { language: "de" },
        ),
        dashboard(
          {
            defrost_count_today: "sensor.today",
            operating_mode: "select.mode",
          },
          [],
        ),
      );
      return !hidden(byId(schema, "defrost-badge"));
    };
    for (const mode of ["heating", "automatic_1", "automatic_2"])
      expect(inMode(mode), mode).toBe(true);
    for (const mode of ["standby", "lowering", "summer", "cooling", "unknown"])
      expect(inMode(mode), mode).toBe(false);
    // the box below the fan is gone
    expect(byId(one, "Abtauen")).toBeNull();
  });

  it("hides the box of a circuit side without known values", () => {
    const schema = new Schema(layoutSource("light"), {}, "de");
    const states = [
      entity("sensor.tc", "unknown", { unit_of_measurement: "°C" }),
      entity("sensor.hp", "unknown", { unit_of_measurement: "bar" }),
    ];
    schema.update(
      mockHass(states, {}, { language: "de" }),
      dashboard(
        {
          condensing_temperature: "sensor.tc",
          refrigerant_high_pressure: "sensor.hp",
        },
        [],
      ),
    );
    expect(hidden(byId(schema, "Kondensation"))).toBe(true);
  });

  it("rejects other documents", () => {
    expect(() => new Schema("<html></html>", {}, "en")).toThrow();
  });
});
