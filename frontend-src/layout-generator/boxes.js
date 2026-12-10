// Value boxes of the schematic. One table for all layouts; the card fills the rectangles with text.
//
// Coordinates are art coordinates (the drawing is scaled by ART into the 2560 x 1570 SVG).
// A box:
//   id      element ID of the group (the card and its tests refer to it)
//   label   [rect ID, label key (data-label), longest expected label text]; omitted for boxes without
//           label
//   rows    [rect ID, value ID (data-value), longest expected value text, value ID while reversed,
//           longest tag text]; the texts only set the width of the box. A row with a tag text names
//           the bus of its value left of it, in half the label size on the baseline of the value
//           (rows of flow and return, data-tag); the box keeps a column for it (data-tag-x: its
//           left end, data-tag-shift: how far the values move while no tag is shown); the margin
//           left of the tags is narrow (TAG_MARGIN), the one right of the values the usual one.
//           Reversed: the refrigerant circuit runs backwards (defrost, cooling; REVERSE in schema.js),
//           a value of one side of the circuit moves to the other heat exchanger.
//   x | cx | rx, y   left edge, centre or right edge, and top edge
//   leaders lines from the box to the drawing: { at, to: [x, y] }. The line starts on the edge facing
//           the target, `at` is the position along that edge. `inGroup` draws it inside the group, so it
//           disappears with the box (boxes of optional values). `cls` sets a class, so that the CSS of
//           the layout can show the line with a drawing variant.
//   width   fixed width (art px) instead of the width of the texts
//   align "left", fontSize: rows of the info box (left aligned, smaller text, no label)
//   placeholder: rect ID of an empty first row that only keeps the left padding (info box)
//   words   no label row; each row names its value in a column on the left (the card writes the
//           translation "row.<value ID>"), the values are aligned at the decimal separator. The width
//           fits the longest name in every language; the card narrows the box to the shown rows
//           (data-words: x of the column, data-word-gap, data-anchor="right" for a box placed by rx).

import { readFileSync } from "node:fs";

export const ART = 1.6;
const VALUE_PX = 26.6; // rendered value size (art px) of a box with the default font size 56
const DEFAULT_FONT = 56;
const LABEL_FONT = 35;
const ROW = 38.1; // row height (art px)
const MARGIN = (34.7 * VALUE_PX) / DEFAULT_FONT; // space between content and box edge
const WORD_GAP = 18; // space between the word column and the values (art px)
const TAG_GAP = 4; // space between the tag column and the values (art px)
const TAG_MARGIN = 10; // space between the tags and the left box edge (art px)
const TAG_FONT = LABEL_FONT / 2; // size of a tag (group units)
// Texts are placed by their middle, half the x-height of Roboto above the baseline (the dashboard
// moves them down by that much); a smaller tag moves down by the difference to stand on the
// baseline of the value.
const X_HEIGHT = 0.528;
const baselineShift = (font, small) => r2(((font - small) * X_HEIGHT) / 2);

export const BOXES = [
  {
    id: "Spreizung",
    label: ["spread_label", "spread", "Spreizung"],
    rows: [
      ["spread_value", "temperature_spread", "-9,9 °C"],
      // the smoothed value below the instant value, marked with "~"
      [
        "spread_second_value",
        "temperature_spread_second",
        "-9,9 °C",
        null,
        "~",
      ],
    ],
    x: 682.61,
    y: 307.61,
    leaders: [
      { at: 690, to: [690, 260] },
      { at: 690, to: [690, 619] },
    ],
  },
  {
    id: "Info",
    align: "left",
    fontSize: 40,
    placeholder: "space-placeholder",
    rows: [
      ["fehlercode_value", "error_code", "Fehlercode: 0"],
      ["anlagendiagnose_value", "system_diagnosis", "Diagnose: OK"],
      ["betriebsmodus_value", "operating_mode", "Modus: Heizen"],
      ["betriebsart_value", "mode_of_operating", "Betriebsart: Warmwasser"],
      ["therm_leistung_value", "thermal_power", "Therm. Leistung: -10,5 kW"],
      ["el_power_value", "electric_power", "El. Leistung: 1,4 kW"],
      ["cop_value", "cop", "COP: 3,7"],
      ["t_room_is_value", "room_temperature", "Raum-Ist: 20,5 °C"],
      ["t_room_set_value", "room_setpoint", "Raum-Soll: 21,0 °C"],
      ["raumthermostat_value", "room_thermostat", "Raumthermostat: Aus"],
    ],
    rx: 1588, // right of the hot water tank, below the floor loop
    y: 608.28,
  },
  {
    id: "Speicher-Soll",
    label: ["storage_setpoint_label", "storage_setpoint", "Soll"],
    rows: [["storage_setpoint_value", "hot_water_setpoint", "65,0 °C"]],
    x: 695.69,
    y: 838.86,
    leaders: [{ at: 865, to: [925, 863] }],
  },
  {
    id: "Speicher",
    label: ["storage_label", "storage", "Speicher"],
    rows: [["storage_value", "hot_water_temperature", "65,0 °C"]],
    x: 552.18,
    y: 838.86,
  },
  {
    // button below "Speicher" and "Soll", as wide as both
    id: "dhw_run",
    rows: [["dhw_run_value", "dhw_run", "Warmwasser bereiten"]],
    x: 552.18,
    width: 260.5,
    y: 922.5,
  },
  {
    id: "buh",
    label: ["buh_info_label", "backup_heater", "Heizstab"],
    rows: [["buh_info_value", "backup_heater_power", "3.000 W"]],
    // between the flow pipe (y 627) and the tank, right of the condensing box
    x: 770,
    y: 644,
    // level from the right edge to the heating rod (x 974)
    leaders: [{ at: 700, to: [974, 700], inGroup: true }],
  },
  {
    id: "Luefter",
    label: ["fan_label", "fan", "Lüfter"],
    rows: [["fan_value", "fan_speed", "999 RPM"]],
    x: 49.5,
    y: 730.78,
    // to the lower of two fans or to the single one (the class follows the fan group)
    leaders: [
      { at: 88, to: [88, 580], cls: "fans-two" },
      { at: 88, to: [88, 500], cls: "fans-one" },
    ],
  },
  {
    // below the fan: the defrosts of the outdoor unit today and in the heating season
    id: "Abtauen",
    label: ["defrost_label", "defrost", "Abtauen"],
    words: true,
    rows: [
      ["defrost_today_value", "defrost_count_today", "99"],
      ["defrost_season_value", "defrost_count_season", "9999"],
    ],
    x: 49.5,
    y: 830,
  },
  {
    id: "Vorlauf-BH",
    label: ["flow_bh_label", "flow_bh", "Vorlauf BH"],
    rows: [
      ["flow_bh_can_value", "tvbh", "65,0 °C", null, "UART"],
      ["flow_bh_uart_value", "tvbh_uart", "65,0 °C", null, "UART"],
    ],
    x: 1273,
    y: 271.27,
    leaders: [{ at: 1332, to: [1332, 474] }],
  },
  {
    id: "Vorlauf-Soll",
    label: ["flow_setpoint_label", "flow_setpoint", "Vorlauf-Soll"],
    rows: [["flow_setpoint_value", "target_supply_temperature", "65,0 °C"]],
    x: 850.31,
    y: 307.61,
  },
  {
    id: "Vorlauf",
    label: ["flow_label", "flow", "Vorlauf"],
    rows: [
      ["flow_can_value", "tv", "65,0 °C", null, "UART"],
      ["flow_uart_value", "tv_uart", "65,0 °C", null, "UART"],
    ],
    x: 852.2,
    y: 413.86,
    leaders: [{ at: 897, to: [897, 619] }],
  },
  {
    // gas line between 4-way valve and plate heat exchanger; right edge as far from the plate heat
    // exchanger (x 580) as the hot gas box from the outdoor heat exchanger (x 242)
    id: "hot_gas_condenser",
    words: true,
    rows: [["hot_gas_condenser_value", "hot_gas_condenser", "95,0 °C"]],
    rx: 566,
    y: 494,
    leaders: [{ at: 517, to: [517, 619], inGroup: true }],
  },
  {
    // discharge pipe above the compressor
    id: "hot_gas",
    words: true,
    rows: [
      ["hot_gas_value", "hot_gas_temperature", "95,0 °C"],
      ["discharge_superheat_value", "discharge_superheat", "50,0 K"],
    ],
    x: 256,
    y: 406,
    // to the outer edge of the bend where the discharge pipe turns right (corner x 337, y 560,
    // radius 12, pipe width 16)
    leaders: [{ at: 312, to: [334.34, 557.34] }],
  },
  {
    // outdoor heat exchanger: its sensor, and the side of the circuit it is on (low pressure while
    // heating, high pressure while reversed)
    id: "Verdampfer",
    words: true,
    rows: [
      ["evaporator_value", "evaporator_temperature", "-9,9 °C"],
      [
        "evaporating_value",
        "evaporating_temperature",
        "-30,0 °C",
        "condensing_temperature",
      ],
      [
        "low_pressure_value",
        "refrigerant_low_pressure",
        "25,0 bar",
        "refrigerant_high_pressure",
      ],
    ],
    x: 282,
    y: 282, // 10 below the EEV (y 272)
    // from the first row, which is always there (the box shrinks to the rows with a value), slanting
    // down to the edge of the outdoor heat exchanger (x 242)
    leaders: [{ at: 301, to: [242, 340] }],
  },
  {
    id: "Ruecklauf",
    label: ["return_flow_label", "return_flow", "Rücklauf"],
    rows: [
      ["return_flow_can_value", "tr", "65,0 °C", null, "UART"],
      ["return_flow_uart_value", "tr_uart", "65,0 °C", null, "UART"],
    ],
    x: 1152.89,
    y: 28.95,
    leaders: [{ at: 1211, to: [1211, 244] }],
  },
  {
    // liquid line (plate heat exchanger -> EEV)
    id: "Kondensat",
    words: true,
    rows: [
      ["kondensat_value", "liquid_temperature", "45,0 °C"],
      ["subcooling_value", "subcooling", "9,9 K"],
    ],
    x: 515,
    y: 28.97,
    leaders: [{ at: 561, to: [548, 245] }],
  },
  {
    id: "TA2",
    label: ["ta2_label", "ta2", "TA2"],
    rows: [["ta2_val", "ta2", "-9,9 °C"]],
    x: 208.23,
    y: 29.56,
    leaders: [{ at: 260, to: [200, 186], inGroup: true }],
  },
  {
    id: "TA",
    label: ["ta_label", "temperature_outside", "TA"],
    rows: [["ta_val", "temperature_outside", "-9,9 °C"]],
    x: 50.17,
    y: 29.6,
  },
  {
    id: "Druck",
    label: ["pressure_label", "pressure", "Druck"],
    rows: [["pressure_value", "water_pressure", "2,5 bar"]],
    x: 1098.56,
    y: 319.22,
    leaders: [{ at: 1155, to: [1155, 464] }],
  },
  {
    id: "Durchfluss",
    label: ["flow_rate_label", "flow_rate", "Durchfluss"],
    rows: [["flow_rate_value", "flow_rate", "1.150 L/h"]],
    x: 959.09,
    y: 28.97,
    leaders: [{ at: 1032, to: [1003, 235] }],
  },
  {
    id: "Umwaelzpumpe",
    label: ["uwp_label", "circulation_pump", "Umwälzpumpe"],
    rows: [["uwp_value", "circulation_pump", "100 %"]],
    x: 763.47,
    y: 28.97,
    leaders: [{ at: 835, to: [857, 224] }],
  },
  {
    id: "EEV",
    label: ["eev_label", "expansion_valve", "EEV"],
    rows: [["eev_val", "expansion_valve", "480 pls"]],
    x: 356.72,
    y: 30.16,
    leaders: [{ at: 410, to: [360, 238] }],
  },
  {
    id: "Verdichter",
    label: ["compressor_label", "compressor", "Verdichter"],
    rows: [["compressor_value", "compressor_speed", "6.000 RPM"]],
    cx: 337,
    y: 820,
    leaders: [{ at: 337, to: [337, 808] }],
  },
  {
    // below the plate heat exchanger (x 580..670): the side of the circuit it is on (high pressure
    // while heating, low pressure while reversed)
    id: "Kondensation",
    words: true,
    rows: [
      [
        "condensing_value",
        "condensing_temperature",
        "-30,0 °C",
        "evaporating_temperature",
      ],
      [
        "high_pressure_value",
        "refrigerant_high_pressure",
        "25,0 bar",
        "refrigerant_low_pressure",
      ],
    ],
    x: 530, // well right of the accumulator (x 437..473)
    y: 724, // below the heater box (bottom y 720)
    // slanting up to the bottom edge of the plate heat exchanger (y 690), about 33 degrees
    leaders: [{ at: 588, to: [610, 690] }],
  },
];

// Values without box: the percentage of the 3-way valves, placed next to the valve (art coordinates of
// the top left corner, size). `left` aligns the text at the left edge.
export const VALVE_TEXTS = [
  {
    id: "BPV-Valve",
    rect: "bypass_value",
    value: "bypass_valve",
    x: 1472.98,
    y: 458.52,
    w: 62.5,
    h: 37.5,
    left: true,
  },
  {
    id: "DHW-Valve",
    rect: "dhw_mixer_value",
    value: "dhw_mixer_position",
    x: 1029.81,
    y: 641.13,
    w: 87.03,
    h: 36.03,
  },
];

// advance widths of Roboto Regular (the Home Assistant font) in em
const EM = JSON.parse(
  readFileSync(new URL("./roboto_widths.json", import.meta.url), "utf-8"),
).em;
const textWidth = (s, px) =>
  [...s].reduce((sum, c) => sum + (EM[c] ?? 0.55), 0) * px;
const sepIndex = (t) => t.search(/[,.]\d/);
const r2 = (v) => Math.round(v * 100) / 100;

// names of the values in the word column, in every language of the card
const LANGUAGES = ["de", "en", "fr", "it"].map(
  (lang) =>
    JSON.parse(
      readFileSync(
        new URL(`../src/translations/${lang}.json`, import.meta.url),
        "utf-8",
      ),
    ).row ?? {},
);
const wordsOf = (id) => {
  const words = LANGUAGES.map((rows) => rows[id]);
  if (words.some((word) => word === undefined))
    throw new Error(`row name of ${id} missing in a translation`);
  return words;
};

// start of a leader: on the edge facing the target, at `at` along it (kept 6 px from the corners)
const start = (box, at, [ex, ey]) => {
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  if (ey >= box.y + box.h)
    return [clamp(at, box.x + 6, box.x + box.w - 6), box.y + box.h, "bottom"];
  if (ey <= box.y)
    return [clamp(at, box.x + 6, box.x + box.w - 6), box.y, "top"];
  if (ex <= box.x)
    return [box.x, clamp(at, box.y + 6, box.y + box.h - 6), "left"];
  return [box.x + box.w, clamp(at, box.y + 6, box.y + box.h - 6), "right"];
};

// Size, position and group content of one box.
export function layoutBox(s, t) {
  const fontLocal = s.fontSize || DEFAULT_FONT;
  const k = VALUE_PX / fontLocal; // art px per group unit
  const labelPx = LABEL_FONT * k;
  const texts = s.rows.map((r) => r[2]);
  const head = (text) =>
    sepIndex(text) >= 0 ? text.slice(0, sepIndex(text)) : text;
  const tail = (text) =>
    sepIndex(text) >= 0 ? text.slice(sepIndex(text)) : "";
  // values with a decimal separator are aligned at it when two or more rows have one
  const split = texts.filter((text) => sepIndex(text) >= 0);
  const aligned = s.words || (!s.align && texts.length > 1 && split.length > 1);
  const columns = aligned ? (s.words ? texts : split) : [];
  const left = Math.max(
    0,
    ...columns.map((text) => textWidth(head(text), VALUE_PX)),
  );
  const right = Math.max(
    0,
    ...columns.map((text) => textWidth(tail(text), VALUE_PX)),
  );
  // word column: the widest name of any value a row can show
  const words = s.words
    ? Math.max(
        ...s.rows.flatMap(([, value, , rev]) =>
          [value, rev]
            .filter(Boolean)
            .flatMap(wordsOf)
            .map((word) => textWidth(word, labelPx)),
        ),
      ) + WORD_GAP
    : 0;
  // tag column on the left: the widest tag and the gap after it
  const tags = s.rows.map((r) => r[4]).filter(Boolean);
  const tag = tags.length
    ? Math.max(...tags.map((text) => textWidth(text, TAG_FONT * k))) + TAG_GAP
    : 0;
  const values = Math.max(
    words + left + right,
    ...texts
      .filter((text) => !aligned || !columns.includes(text))
      .map((text) => textWidth(text, VALUE_PX)),
  );
  const content = Math.max(
    s.label ? textWidth(s.label[2], labelPx) : 0,
    values + tag,
  );
  const margin = tag ? TAG_MARGIN : MARGIN; // left of the content
  const w = s.width ?? Math.ceil(content + margin + MARGIN);
  // values between the tag column and the right margin; without tags the whole box
  const start = tag ? margin + tag : 0;
  const end = tag ? w - MARGIN : w;
  // decimal column: after the words, values end at the right margin; else the block is centred
  // between start and end
  const sep = !aligned
    ? null
    : s.words
      ? (w - MARGIN - right) / k
      : ((start + end - left - right) / 2 + left) / k;
  const x = s.x ?? (s.rx != null ? s.rx - w : s.cx - w / 2);
  const box = { x, y: s.y, w, h: ROW * (s.rows.length + (s.label ? 1 : 0)) };

  const L = (v) => r2(v / k); // art length -> group units
  const look = `fill="${t.box}" stroke="${t.boxLine}" stroke-width="${L(1.5)}"`;
  const rect = (id, i, data, pad = 0) =>
    `<rect x="${pad}" y="${L(ROW * i)}" width="${r2(L(w) - pad)}" height="${L(ROW)}" ${look} id="${id}" ${data}/>`;
  let body = "";
  if (s.placeholder)
    body += `<rect x="0" y="0" width="${L(w)}" height="${L(ROW)}" fill="none" stroke="none" id="${s.placeholder}" />`;
  const reversed = (name, key) =>
    key ? `data-${name}-reversed="${key}" ` : "";
  if (s.label) body += rect(s.label[0], 0, `data-label="${s.label[1]}" `);
  s.rows.forEach(([id, value, , rev, tagText], i) => {
    body += rect(
      id,
      i + (s.label ? 1 : 0),
      `data-value="${value}" ${reversed("value", rev)}${tagText ? 'data-tag="bus" ' : ""}`,
      s.align === "left" ? L(MARGIN) : 0,
    );
  });
  // sample texts, only for a preview of the layout (the card writes the real ones)
  let sample = "";
  const cx = L(w) / 2;
  if (s.label)
    sample += `<text x="${cx}" y="${L(ROW / 2) + 3}" font-size="${LABEL_FONT}" text-anchor="middle" dominant-baseline="middle" fill="${t.lbl}">${s.label[2]}</text>`;
  s.rows.forEach(([, value, text, , tagText], i) => {
    const y = L(ROW * (i + (s.label ? 1 : 0)) + ROW / 2) + 6;
    if (tagText)
      sample += `<text x="${L(margin)}" y="${r2(y + baselineShift(fontLocal, TAG_FONT))}" font-size="${r2(TAG_FONT)}" dominant-baseline="middle" fill="${t.lbl}">${tagText}</text>`;
    if (s.words)
      sample += `<text x="${L(MARGIN)}" y="${y}" font-size="${LABEL_FONT}" dominant-baseline="middle" fill="${t.lbl}">${wordsOf(value)[0]}</text>`;
    if (aligned && sepIndex(text) >= 0) {
      sample += `<text y="${y}" font-size="${fontLocal}" dominant-baseline="middle" fill="${t.txt}"><tspan x="${r2(sep)}" text-anchor="end">${head(text)}</tspan><tspan x="${r2(sep)}" text-anchor="start">${tail(text)}</tspan></text>`;
      return;
    }
    const x = s.align === "left" ? L(MARGIN) : cx;
    const anchor = s.align === "left" ? "start" : "middle";
    sample += `<text x="${x}" y="${y}" font-size="${fontLocal}" text-anchor="${anchor}" dominant-baseline="middle" fill="${t.txt}">${text}</text>`;
  });
  const wordAttrs =
    (s.words
      ? ` data-words="${L(MARGIN)}" data-word-gap="${L(WORD_GAP)}"${s.rx != null ? ' data-anchor="right"' : ""}`
      : "") +
    (tag
      ? ` data-tag-x="${L(margin)}" data-tag-shift="${L((w - start - end) / 2)}" data-tag-y="${baselineShift(fontLocal, TAG_FONT)}"`
      : "");
  return { box, k, sep, wordAttrs, body, sample };
}

// Builds all boxes: the groups (on top of the drawing) and the leaders that belong to the drawing.
export function renderBoxes(t, preview = false) {
  let groups = "";
  const leaders = [];
  for (const s of BOXES) {
    const { box, k, sep, wordAttrs, body, sample } = layoutBox(s, t);
    const tx = box.x * ART;
    const ty = box.y * ART;
    const sc = k * ART;
    const local = (px, py) => [
      r2((px * ART - tx) / sc),
      r2((py * ART - ty) / sc),
    ];
    let inner = "";
    for (const l of s.leaders || []) {
      const [sx, sy, edge] = start(box, l.at, l.to);
      if (l.inGroup) {
        const [a, b] = [local(sx, sy), local(...l.to)];
        inner += `<path class="leader" data-edge="${edge}" d="M${a[0]} ${a[1]} L${b[0]} ${b[1]}" stroke-width="${r2(1.5 / k)}" />`;
      } else {
        leaders.push(
          `<path${l.cls ? ` class="${l.cls}"` : ""} d="M${r2(sx)} ${r2(sy)} L${l.to[0]} ${l.to[1]}" data-box="${s.id}" data-edge="${edge}" stroke="${t.line}" stroke-opacity=".5" stroke-width="1.5"/>`,
        );
      }
    }
    const sepAttr = (sep != null ? ` data-sep="${r2(sep)}"` : "") + wordAttrs;
    groups += `<g id="${s.id}"${sepAttr} transform="translate(${r2(tx)} ${r2(ty)}) scale(${Math.round(sc * 10000) / 10000})">${inner}${body}${preview ? sample : ""}</g>`;
  }
  for (const v of VALVE_TEXTS) {
    const align = v.left ? ' data-align="left"' : "";
    groups += `<g id="${v.id}"><rect style="fill:none;stroke:none" id="${v.rect}" data-value="${v.value}" x="${r2(v.x * ART)}" y="${r2(v.y * ART)}" width="${r2(v.w * ART)}" height="${r2(v.h * ART)}"${align} /></g>`;
  }
  return { groups, leaders: leaders.join("") };
}
