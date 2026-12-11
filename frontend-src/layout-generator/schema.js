// The drawing of the schematic: refrigerant circuit with 4-way valve, water circuit, tank, components.
// Design rule: every style value lives in the SVG. The card only supplies numbers and states:
//   - data-state on elements (on / off / unknown), set from data-run-map
//   - CSS custom properties --k-* (0..1) on the <svg>, set from data-temp-vars
// The SVG maps them to colours (CSS color-mix) and pauses animations of idle parts.
// All coordinates are art coordinates (scaled by ART into the SVG).

import { ART, renderBoxes } from "./boxes.js";

// rounded polyline, radius r at every corner
const rp = (pts, r = 20) => {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1],
      [x, y] = pts[i],
      [nx, ny] = pts[i + 1];
    const l1 = Math.hypot(x - px, y - py),
      l2 = Math.hypot(nx - x, ny - y),
      k1 = Math.min(r, l1 / 2) / l1,
      k2 = Math.min(r, l2 / 2) / l2;
    d += ` L${(x - (x - px) * k1).toFixed(1)} ${(y - (y - py) * k1).toFixed(1)} Q${x} ${y} ${(x + (nx - x) * k2).toFixed(1)} ${(y + (ny - y) * k2).toFixed(1)}`;
  }
  const e = pts[pts.length - 1];
  return d + ` L${e[0]} ${e[1]}`;
};
// length of the same rounded polyline (keeps the dash pattern continuous across paths)
const rpLen = (pts, r = 20) => {
  let len = 0,
    cur = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1],
      [x, y] = pts[i],
      [nx, ny] = pts[i + 1];
    const l1 = Math.hypot(x - px, y - py),
      l2 = Math.hypot(nx - x, ny - y),
      c1 = Math.min(r, l1 / 2),
      c2 = Math.min(r, l2 / 2);
    const sx = x - ((x - px) * c1) / l1,
      sy = y - ((y - py) * c1) / l1,
      ex = x + ((nx - x) * c2) / l2,
      ey = y + ((ny - y) * c2) / l2;
    len += Math.hypot(sx - cur[0], sy - cur[1]);
    let prev = [sx, sy];
    for (let k = 1; k <= 24; k++) {
      const u = k / 24,
        bx = (1 - u) ** 2 * sx + 2 * (1 - u) * u * x + u * u * ex,
        by = (1 - u) ** 2 * sy + 2 * (1 - u) * u * y + u * u * ey;
      len += Math.hypot(bx - prev[0], by - prev[1]);
      prev = [bx, by];
    }
    cur = [ex, ey];
  }
  const e = pts[pts.length - 1];
  return len + Math.hypot(e[0] - cur[0], e[1] - cur[1]);
};

// Value IDs whose numbers colour the drawing: --k-* = (value - min) / (max - min), limited to 0..1.
// The first value ID that has a value counts.
const TEMP_VARS = {
  // refrigerant: blue at 25 degC and below, red at 100 degC and above
  "--k-hotgas": { id: ["hot_gas_temperature"], min: 25, max: 100 },
  "--k-hotgas-cond": {
    id: ["hot_gas_condenser", "hot_gas_temperature"],
    min: 25,
    max: 100,
  },
  "--k-evap": { id: ["evaporator_temperature"], min: 25, max: 100 },
  "--k-liquid": { id: ["liquid_temperature"], min: 25, max: 100 },
  // pipe water: 20 degC (floor heating, blue) to 45 degC (domestic hot water, red)
  "--k-vorlauf": { id: ["tv"], min: 20, max: 45 },
  "--k-vorlauf-bh": { id: ["tvbh"], min: 20, max: 45 },
  "--k-ruecklauf": { id: ["tr"], min: 20, max: 45 },
  "--k-speicher-p": { id: ["hot_water_temperature"], min: 20, max: 45 },
  // tank water has its own, wider scale: 20 degC to 70 degC (PV surplus)
  "--k-speicher": { id: ["hot_water_temperature"], min: 20, max: 70 },
  // valve shares (0..1) decide how the temperatures mix at the valves
  "--k-mischer": { id: ["dhw_mixer_position"], min: 0, max: 100 },
  "--k-bypass": { id: ["bypass_valve"], min: 0, max: 100 },
  // fan speed: 0..1000 RPM
  "--k-fan": { id: ["fan_speed"], min: 0, max: 1000 },
};

// Elements that get data-state from a value: "on" = state on, "gt0" = number > 0, "ge" = number >= value,
// "eq" = state equals value.
const RUN_MAP = {
  fan: { id: "fan_speed", mode: "gt0" },
  // "on" with two or more fans: two are drawn instead of one (see .fans-one / .fans-two in the CSS)
  "fans-two": { id: "outdoor_fans", mode: "ge", value: "2" },
  "gas-flow": { id: "compressor_running", mode: "on" },
  "gas-bubbles": { id: "compressor_running", mode: "on" },
  "compressor-symbol": { id: "compressor_running", mode: "on" },
  "water-flow": { id: "pump_running", mode: "on" },
  "pump-symbol": { id: "pump_running", mode: "on" },
  "eev-symbol": { id: "pressure_equalization", mode: "on" },
  "buh-schema": { id: "backup_heater_power", mode: "gt0" },
  "fw-heat": { id: "four_way_valve", mode: "eq", value: "heating" },
  "fw-cool": { id: "four_way_valve", mode: "eq", value: "cooling" },
  "fw-bridge": { id: "compressor_running", mode: "on" },
  "fourway-symbol": { id: "compressor_running", mode: "on" },
};

// The refrigerant circuit runs backwards (defrost, cooling): value rows and labels with a "reversed"
// variant switch to it (boxes.js).
const REVERSE = { id: "four_way_valve", mode: "eq", value: "cooling" };

// Centre of the defrost pill in the evaporator (x 150..242, top fifth of y 186..690).
const DEFROST_X = 196;
const DEFROST_Y = 206;
// The plates of the evaporator start below the count.
const DEFROST_PLATES = 222;
// Lower end of the plates and the length they fade out over at each end: 20 px of the
// layout (the drawing is scaled by ART).
const PLATES_BOTTOM = 666;
const FADE = 20 / ART;
// Snowflake, 24 x 24.
const SNOWFLAKE =
  "M20.79,13.95L18.46,14.57L16.46,13.44V10.56L18.46,9.43L20.79,10.05L21.31,8.12L19.54,7.65L20,5.88L18.07,5.36L17.45,7.69L15.45,8.82L13,7.4V5.12L14.71,3.41L13.29,2L12,3.29L10.71,2L9.29,3.41L11,5.12V7.4L8.5,8.82L6.5,7.69L5.92,5.36L4,5.88L4.47,7.65L2.7,8.12L3.22,10.05L5.55,9.43L7.55,10.56V13.45L5.55,14.58L3.22,13.96L2.7,15.89L4.47,16.36L4,18.12L5.93,18.64L6.55,16.31L8.55,15.18L11,16.6V18.88L9.29,20.59L10.71,22L12,20.71L13.29,22L14.7,20.59L13,18.88V16.6L15.5,15.17L17.5,16.3L18.12,18.63L20,18.12L19.53,16.35L21.3,15.88L20.79,13.95M9.5,10.56L12,9.11L14.5,10.56V13.44L12,14.89L9.5,13.44V10.56Z";

export function buildSvg(t, preview = false) {
  const S = t.state;
  const glass = (c, o = 0.18, w = 2) =>
    `fill="${c}" fill-opacity="${o}" stroke="${c}" stroke-opacity=".9" stroke-width="${w}"`;
  const wide = (d, paint) =>
    `<path d="${d}" stroke="${paint}" stroke-width="16"/>`;
  // phase = global distance (along the flow) of the path start; paths that continue each other share one
  // dash pattern. The movement is a CSS animation (class "flow") so that it can be paused per state.
  const core = (d, paint, o = {}) => {
    // water dashes are 20 % larger than the gas dashes; same period (14) and speed
    const m = (((o.phase ?? 0) % 14) + 14) % 14;
    return `<path${o.id ? ` id="${o.id}"` : ""} class="flow" style="--ph:${m.toFixed(2)}px" d="${d}" stroke="${paint}" stroke-width="${o.water ? 3.6 : 3}" stroke-linecap="round" stroke-dasharray="${o.water ? "2.4 11.6" : "2 12"}"/>`;
  };
  const chip = (x, y, txt) =>
    `<rect x="${x - 40}" y="${y - 17}" width="80" height="34" rx="8" ${glass(t.cold, 0.25)}/><text x="${x}" y="${y + 6}" fill="${t.text}" font-size="16" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="600">${txt}</text>`;
  // 3-way valve as T piece: two ports left/right, stem up, flap pivoting at the bottom (angle set by the card)
  const tValve = (cx, cy, rot, fid) =>
    `<g transform="rotate(${rot} ${cx} ${cy})"><path d="M${cx - 46} ${cy - 14} H${cx - 14} V${cy - 48} H${cx + 14} V${cy - 14} H${cx + 46} V${cy + 14} H${cx - 46} Z" ${glass(t.warm, 0.1)}/><path id="${fid}" d="M${cx} ${cy + 14} V${cy - 8}" stroke="${t.line}" stroke-opacity=".85" stroke-width="3" stroke-linecap="round" fill="none" data-pivot="${cx} ${cy + 14}" data-a0="48" data-a1="-48"/><circle cx="${cx}" cy="${cy + 14}" r="3.5" fill="${t.line}" fill-opacity=".85"/></g>`;
  // Plates of a heat exchanger; they fade out at both ends (FADE).
  const plates = (x, top = 210) => {
    const id = `plates${x}`;
    const fade = (FADE / (PLATES_BOTTOM - top)).toFixed(3);
    return (
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${top}" x2="0" y2="${PLATES_BOTTOM}">` +
      `<stop offset="0" stop-color="${t.line}" stop-opacity="0"/><stop offset="${fade}" stop-color="${t.line}"/>` +
      `<stop offset="${(1 - fade).toFixed(3)}" stop-color="${t.line}"/><stop offset="1" stop-color="${t.line}" stop-opacity="0"/></linearGradient>` +
      Array.from(
        { length: 9 },
        (_, i) =>
          `<path d="M${x + 14 + i * 8} ${top} V${PLATES_BOTTOM}" stroke="url(#${id})" stroke-opacity=".5" stroke-width="2"/>`,
      ).join("")
    );
  };
  const blade = (i) =>
    `<path d="M0 -6 C14 -14 34 -28 38 -44 C18 -50 4 -32 0 -6 Z" transform="rotate(${i * 72})" ${glass(t.cold, 0.35)}/>`;
  const fan = (cx, cy) =>
    `<g transform="translate(${cx} ${cy})"><rect x="-56" y="-62" width="112" height="124" rx="16" ${glass(t.line, 0.12)}/><circle r="50" fill="none" stroke="${t.cold}" stroke-opacity=".8" stroke-width="2.5"/><circle r="38" fill="none" stroke="${t.cold}" stroke-opacity=".25" stroke-width="1.5"/><g class="spin">${[0, 1, 2, 3, 4].map(blade).join("")}<circle r="9" fill="${t.panel}" stroke="${t.cold}" stroke-width="2.5"/></g>${[
      [-46, -52],
      [46, -52],
      [-46, 52],
      [46, 52],
    ]
      .map(
        ([x, y]) =>
          `<circle cx="${x}" cy="${y}" r="3" fill="${t.line}" opacity=".6"/>`,
      )
      .join("")}</g>`;
  // rotor: rounded outline, diagonal stripes (clipped) that move; class "stripes"
  const rotor = (id, x, y, w, h, rev, color) => {
    const bars = Array.from(
      { length: 16 },
      (_, i) =>
        `<rect x="${x + w / 2 - 112 + i * 14}" y="${y + h / 2 - 100}" width="7" height="200" fill="${color}" opacity=".75"/>`,
    ).join("");
    return `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14"/></clipPath><g clip-path="url(#${id})"><g transform="rotate(35 ${x + w / 2} ${y + h / 2})"><g class="stripes${rev ? " rev" : ""}">${bars}</g></g></g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="none" stroke="${color}" stroke-width="2"/>`;
  };

  // ---- water network (flow direction = path direction) ----
  const coilAPts = [
    [944, 627],
    [944, 735],
    [1160, 735],
    [1160, 780],
    [944, 780],
    [944, 825],
    [1160, 825],
    [1160, 870],
    [944, 870],
    [944, 915],
    [1160, 915],
  ];
  const coilBPts = [
    [1160, 915],
    [1190, 915],
    [1190, 627],
    [1072, 627],
  ];
  const stemPts = [
    [1072, 627],
    [1072, 481],
    [1450, 481],
  ];
  const bypassPts = [
    [1450, 481],
    [1450, 252],
    [1370, 252],
  ];
  const floorPts = [
    [1450, 481],
    [1450, 582],
    [1565, 582],
    [1565, 77],
  ];
  const retPts = [
    [1370, 77],
    [1370, 252],
  ];
  const coilA = rp(coilAPts, 18),
    coilB = rp(coilBPts, 18),
    stem = rp(stemPts),
    bypass = rp(bypassPts),
    floorS = rp(floorPts),
    ret = rp(retPts);
  const mainP = "M1370 252 H670",
    s1 = "M670 627 H944",
    direct = "M944 627 H1072";

  // dash phase bookkeeping (global distance from the condenser outlet)
  const phCenter = 274 + 128; // phase at the DHW valve centre via the direct branch
  const lenA = rpLen(coilAPts, 18),
    lenB = rpLen(coilBPts, 18);
  const phCoil = 274 + ((((phCenter - (274 + lenA + lenB)) % 14) + 14) % 14); // coil arrives in phase
  const phCoilB = phCoil + lenA;
  const phB = phCenter + rpLen(stemPts); // BPV centre
  const phMain = phB + rpLen(bypassPts); // return line after the junction

  // colours come from CSS variables (see <style>); gradients run along the pipes between measuring points
  const stop = (o, v, op) =>
    `<stop offset="${o}" style="stop-color:var(${v})${op === undefined ? "" : `;stop-opacity:${op}`}"/>`;
  const grad = (id, axis, stops) =>
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" ${axis}>${stops.join("")}</linearGradient>`;
  const P = (id) => `url(#${id})`;
  const solid = (v) => `var(${v})`;

  // ---- refrigerant circuit with 4-way valve ----
  // compressor -> 4-way valve (D top) -> plate HX (E right) / outdoor coil (C left); suction (S bottom) ->
  // accumulator -> compressor. The valve is a rotary valve: a disc with two quarter channels in pipe
  // width. Heating: D->E and C->S. On reversal the disc turns by 90 deg: D->E becomes E->S, C->S becomes
  // D->C. Each channel takes the colour of the pipe it feeds, so direction and colour stay right.
  // State from the card: #fw-heat is "on" for heating, "off" when reversed, "unknown" without value;
  // #fw-cool is "on" for cooling. Reversed: liquid line and the two coil-side gas lines run backwards,
  // the colours of the gas lines swap.
  const REV = 'svg:has(#fw-heat[data-state="off"])';
  const VX = 455,
    VY = 627,
    VR = 32;
  const C = `M242 ${VY} H${VX - VR}`;
  const E = `M${VX + VR} ${VY} H580`;
  const Sx = `M${VX} ${VY + VR} V680`;
  // discharge D: compressor top -> up, over the gas line C (bridge) -> into the valve from above
  const D = rp(
    [
      [337, 665],
      [337, 560],
      [VX, 560],
      [VX, VY - VR],
    ],
    12,
  );
  const SUC = "M437 770 H365";
  const dash = (d, paint, cls = "", ph = 0) =>
    `<path class="flow${cls ? " " + cls : ""}" style="--ph:${ph}px;stroke:${paint}" d="${d}" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 12"/>`;
  const pipe = (d, paint, cls = "") =>
    `<path${cls ? ` class="${cls}"` : ""} d="${d}" style="stroke:${paint}" stroke-width="16"/>`;
  const base = (d, w = 16) =>
    `<path d="${d}" style="stroke:var(--bg-color,${t.bg})" stroke-width="${w}" fill="none"/>`;
  const chan = (d, paint) =>
    `<path d="${d}" style="stroke:${paint}" stroke-width="16" stroke-opacity=".28"/>${dash(d, paint)}`;
  const collar = (x, y, vert) =>
    `<rect x="${x - (vert ? 11 : 3)}" y="${y - (vert ? 3 : 11)}" width="${vert ? 22 : 6}" height="${vert ? 6 : 22}" rx="2" fill="${t.line}" fill-opacity=".6"/>`;
  const valve = `<g id="fourway-symbol" data-more-info="four_way_valve" style="cursor:pointer"><circle cx="${VX}" cy="${VY}" r="${VR}" style="fill:var(--bg-color,${t.bg})"/><circle cx="${VX}" cy="${VY}" r="${VR}" fill="${t.line}" fill-opacity=".08"/>
<g transform="translate(${VX} ${VY})"><g id="fw-rotor" fill="none">${chan(`M0 ${-VR} Q0 0 ${VR} 0`, "var(--col-e0)")}${chan(`M${-VR} 0 Q0 0 0 ${VR}`, "var(--col-cline)")}</g></g>
<circle cx="${VX}" cy="${VY}" r="${VR}" fill="none" stroke="${t.line}" stroke-opacity=".9" stroke-width="2"/>${collar(VX, VY - VR, true)}${collar(VX, VY + VR, true)}${collar(VX - VR, VY, false)}${collar(VX + VR, VY, false)}</g>`;
  // hermetic rotary compressor: vertical shell, motor (stator + turning rotor) on top, rolling piston below
  const comp = t.compressor;
  const compressor = `<g id="compressor-symbol" data-more-info="compressor_running"><g transform="translate(-91 0)"><rect x="396" y="802" width="64" height="6" rx="3" fill="${comp}" fill-opacity=".5"/><rect x="400" y="665" width="56" height="140" rx="26" fill="${t.bg}"/><rect x="400" y="665" width="56" height="140" rx="26" ${glass(comp, 0.12)}/>
${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M409 ${697 + i * 7} H418 M438 ${697 + i * 7} H447" stroke="${comp}" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/>`).join("")}
${rotor("rotor1", 421, 692, 14, 46, false, comp)}<path d="M428 738 V752" stroke="${comp}" stroke-opacity=".7" stroke-width="3"/>
<circle cx="428" cy="770" r="17" fill="none" stroke="${comp}" stroke-opacity=".9" stroke-width="2"/><g transform="translate(428 770)"><g class="orbit"><circle cx="6" cy="0" r="10" fill="${comp}" fill-opacity=".45" stroke="${comp}" stroke-width="1.5"/><circle cx="0" cy="0" r="2.5" fill="${comp}"/></g></g></g></g>`;
  const accumulator = `<g id="accumulator" transform="translate(97 0)"><rect x="340" y="680" width="36" height="110" rx="18" fill="${t.bg}" fill-opacity=".85"/><path d="M341 762 H375 V772 Q375 789 358 789 Q341 789 341 772 Z" style="fill:var(--col-suct)" fill-opacity=".35"/><path d="M366 690 V772 Q366 778 360 778 Q354 778 354 772 V742" fill="none" stroke="${t.line}" stroke-opacity=".5" stroke-width="2"/><rect x="340" y="680" width="36" height="110" rx="18" ${glass(t.cold, 0.1)}/></g>`;
  // crossing D over C: the D pipe is drawn once more on top, clipped to the crossing, on an opaque base of
  // pipe width; same path and dash phase, so it continues seamlessly; two thin rails mark the upper pipe
  const bridge = `<clipPath id="fw-xclip"><rect x="328" y="611" width="18" height="32"/></clipPath><g id="fw-bridge" fill="none"><g clip-path="url(#fw-xclip)">${base(D)}<path d="${D}" style="stroke:var(--col-hotgas)" stroke-width="16" stroke-opacity=".28"/>${dash(D, "var(--col-hotgas)")}</g><path d="M329 612 V642 M345 612 V642" stroke="${t.line}" stroke-opacity=".55" stroke-width="1.5"/></g>`;
  // liquid line: heating = plate -> EEV -> outdoor coil; reversed = outdoor coil -> EEV -> plate
  const liquidFlow = `<g class="fw-fwd">${core("M580 252 H350", "url(#gtopdash)")}</g><g class="fw-rev">${core("M242 252 H420", "url(#gtopdash-r)")}</g>`;
  // gas leaving the EEV: dashes fade out in the throat while bubbles fade in and grow (negative delay: the
  // bubbles are already under way when the page is built)
  const bubbleRow = (cx, cls) =>
    Array.from(
      { length: 7 },
      (_, i) =>
        `<circle class="bub${cls}" style="animation-delay:${(0.6 + 2.1 * i - 14.7).toFixed(2)}s" cx="${cx}" cy="252" r="1.5"/>`,
    ).join("");
  const bubbles = `<g class="fw-fwd">${bubbleRow(365, "")}</g><g class="fw-rev">${bubbleRow(405, " r")}</g>`;

  const gradients = [
    // refrigerant, top line (flow right to left): liquid line -> throat -> evaporator side
    grad("gtop", 'x1="580" y1="0" x2="242" y2="0"', [
      stop(0, "--col-liquid"),
      stop(0.444, "--col-liquid"),
      stop(0.68, "--col-evap"),
      stop(1, "--col-evap"),
    ]),
    grad("gtopdash", 'x1="580" y1="0" x2="350" y2="0"', [
      stop(0, "--col-liquid", 1),
      stop(0.848, "--col-liquid", 1),
      stop(1, "--col-evap", 0),
    ]),
    // refrigerant, bottom line (flow left to right): suction side -> compressor -> hot gas -> condenser inlet
    grad("gbot", 'x1="242" y1="0" x2="580" y2="0"', [
      stop(0, "--col-evap"),
      stop(0.34, "--col-evap"),
      stop(0.66, "--col-hotgas"),
      stop(1, "--col-hotgas-cond"),
    ]),
    // water
    grad("gdirect", 'x1="944" y1="0" x2="1072" y2="0"', [
      stop(0, "--col-vorlauf"),
      stop(1, "--col-valve"),
    ]),
    grad("gcoilA", 'x1="0" y1="627" x2="0" y2="915"', [
      stop(0, "--col-vorlauf"),
      stop(0.219, "--col-coilin"),
      stop(0.375, "--col-coilin"),
      stop(0.6875, "--col-coilmid"),
      stop(1, "--col-coilout"),
    ]),
    grad("gcoilB", 'x1="0" y1="915" x2="0" y2="627"', [
      stop(0, "--col-coilout"),
      stop(0.78, "--col-coilout"),
      stop(1, "--col-valve"),
    ]),
    grad("gstem", 'x1="1072" y1="0" x2="1450" y2="0"', [
      stop(0, "--col-valve"),
      stop(1, "--col-vorlauf-bh"),
    ]),
    grad("gmain", 'x1="1450" y1="0" x2="1330" y2="0"', [
      stop(0, "--col-vorlauf-bh"),
      stop(0.6667, "--col-ruecklauf"),
      stop(1, "--col-ruecklauf"),
    ]),
    grad("gret", 'x1="0" y1="190" x2="0" y2="252"', [
      stop(0, "--col-floorret"),
      stop(1, "--col-ruecklauf"),
    ]),
    grad("gretdash", 'x1="0" y1="190" x2="0" y2="250"', [
      stop(0, "--col-floorret", 1),
      stop(1, "--col-ruecklauf", 0),
    ]),
    // reversed liquid line and the gas line between valve and plate HX
    grad("gtopdash-r", 'x1="242" y1="0" x2="420" y2="0"', [
      stop(0, "--col-evap", 1),
      stop(0.85, "--col-evap", 1),
      stop(1, "--col-liquid", 0),
    ]),
    grad("geline", `x1="${VX + VR}" y1="0" x2="580" y2="0"`, [
      stop(0, "--col-e0"),
      stop(1, "--col-e1"),
    ]),
  ].join("");

  const wides = [
    // paint attributes cannot hold var(); solid colours are given through style
    `<path d="M580 252 H242" stroke="${P("gtop")}" stroke-width="16"/>`,
    pipe(C, "var(--col-cline)") +
      pipe(E, "url(#geline)") +
      pipe(Sx, "var(--col-suct)") +
      pipe(SUC, "var(--col-suct)") +
      pipe(D, "var(--col-hotgas)"),
    `<path d="${s1}" style="stroke:${solid("--col-vorlauf")}" stroke-width="16"/>`,
    wide(direct, P("gdirect")),
    wide(coilA, P("gcoilA")),
    wide(coilB, P("gcoilB")),
    wide(stem, P("gstem")),
    wide(
      rp([
        [1450, 481],
        [1450, 252],
        [670, 252],
      ]),
      P("gmain"),
    ),
    `<path d="${floorS}" style="stroke:${solid("--col-vorlauf-bh")}" stroke-width="16"/>`,
    wide(ret, P("gret")),
  ].join("");

  const gasFlow = `<g id="gas-flow">${liquidFlow}${dash(C, "var(--col-cline)", "turn")}${dash(E, "url(#geline)", "turn")}${dash(Sx, "var(--col-suct)")}${dash(SUC, "var(--col-suct)")}${dash(D, "var(--col-hotgas)")}</g>`;
  const waterFlow = `<g id="water-flow">
<g id="water-main"><path class="flow" style="--ph:0px;stroke:${solid("--col-vorlauf")}" d="${s1}" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="2.4 11.6"/>${core(stem, P("gstem"), { water: true, phase: phCenter })}${core(mainP, P("gmain"), { water: true, phase: phMain })}</g>
<g id="dhw-closed-arrows">${core(direct, P("gdirect"), { water: true, phase: 274 })}</g>
<g id="dhw-open-arrows">${core(coilA, P("gcoilA"), { water: true, phase: phCoil })}${core(coilB, P("gcoilB"), { water: true, phase: phCoilB })}</g>
<g id="bpv-open-arrows">${core(bypass, P("gmain"), { water: true, phase: phB })}</g>
<g id="bpv-closed-arrows"><path class="flow" style="--ph:${(phB % 14).toFixed(2)}px;stroke:${solid("--col-vorlauf-bh")}" d="${floorS}" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="2.4 11.6"/>${core(ret, P("gretdash"), { water: true, phase: 0 })}</g>
</g>`;

  // Defrosts of today: snowflake and count near the top of the evaporator, centred on
  // data-cx; the card writes the number, centres both and hides them without a known count.
  const defrostBadge = `<g id="defrost-badge" data-more-info="defrost_count_today" data-cx="${DEFROST_X}" data-cy="${DEFROST_Y}" style="display:none"><path id="defrost-badge-flake" d="${SNOWFLAKE}" fill="${t.cold}"/><text id="defrost-badge-text" y="${DEFROST_Y}" dy="0.264em" font-size="20" font-weight="600" fill="${t.txt}"></text></g>`;
  const boxes = renderBoxes(t, preview);
  const art = `
<defs>${gradients}<linearGradient id="tankfadeg" gradientUnits="userSpaceOnUse" x1="0" y1="690" x2="0" y2="760"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="tankfade" maskUnits="userSpaceOnUse" x="902" y="690" width="328" height="265"><rect x="902" y="690" width="328" height="265" fill="url(#tankfadeg)"/></mask></defs>
<g id="water-tank"><rect class="tank-water" x="902" y="690" width="328" height="265" rx="48"/></g>
${boxes.leaders}
<g fill="none" stroke-linejoin="round"><g mask="url(#tankfade)"><path d="${coilA}" stroke="${t.bg}" stroke-opacity=".85" stroke-width="22"/><path d="${coilB}" stroke="${t.bg}" stroke-opacity=".85" stroke-width="22"/></g><g opacity=".28">${wides}</g><g mask="url(#tankfade)" opacity=".55">${wide(coilA, P("gcoilA"))}${wide(coilB, P("gcoilB"))}</g>${gasFlow}${waterFlow}</g>
<rect x="150" y="186" width="92" height="504" rx="14" ${glass(t.line, 0.2)}/>${plates(150, DEFROST_PLATES)}
${defrostBadge}
<rect x="580" y="186" width="90" height="504" rx="14" ${glass(t.line, 0.2)}/>${plates(580)}
<g id="fan"><g id="fans-two" class="fans-two">${fan(88, 357)}${fan(88, 518)}</g><g id="fans-one" class="fans-one">${fan(88, 438)}</g></g>
<g id="eev-symbol" data-more-info="pressure_equalization" style="cursor:pointer"><g transform="translate(220 152)"><path id="eev-body" d="M200 90 L150 96 L130 80 L130 120 L150 104 L200 110 Z" ${glass(t.cold, 0.18)}/></g><rect x="338" y="226" width="92" height="52" fill="#000" fill-opacity="0"/></g><g id="gas-bubbles">${bubbles}</g>
${accumulator}
${compressor}
${bridge}
${valve}
<g id="fw-heat"/><g id="fw-cool"/>
<g id="pump-symbol" data-more-info="pump_running"><g transform="translate(707 152)"><rect x="108" y="76" width="84" height="48" rx="12" ${glass(t.warm, 0.22)}/><rect x="100" y="82" width="10" height="36" rx="3" fill="${t.warm}" opacity=".6"/><rect x="190" y="82" width="10" height="36" rx="3" fill="${t.warm}" opacity=".6"/><g fill="none" stroke="${t.warm}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path class="blink" d="M165 88 L150 100 L165 112"/><path class="blink b2" d="M145 88 L130 100 L145 112"/></g></g></g>
${chip(1003, 252, "FLS")}${chip(1155, 481, "DS")}
${tValve(1072, 627, 0, "dhw-flap")}
${tValve(1450, 481, -90, "bpv-flap")}
<g id="buh-schema"><rect id="buh-rod" x="974" y="690" width="12" height="250" rx="6" fill="${t.warm}"/><rect id="buh-rod-glow" x="974" y="690" width="12" height="250" rx="6" fill="none" stroke="${t.warm}" stroke-width="10" stroke-opacity=".25"/><rect x="966" y="655" width="28" height="30" rx="5" fill="${t.panel}" stroke="${t.acc}" stroke-width="2"/><path id="buh-control" d="M983 659 L973 672 L979 672 L977 681 L987 668 L981 668 Z" fill="#7f7f7f" stroke-linejoin="round"/></g>`;

  const PAL = t.water;
  // piecewise palette lookup for a number expression x in 0..1 (nested color-mix)
  const pal = (x) => {
    const n = PAL.length - 1;
    let c = "var(--p0)";
    for (let i = 1; i <= n; i++)
      c = `color-mix(in oklab,var(--p${i}) calc(clamp(0,(${x})*${n} - ${i - 1},1)*100%),${c})`;
    return c;
  };
  const gas = (x) =>
    `color-mix(in oklab,var(--c-gas-hot) calc(clamp(0,(${x}),1)*100%),var(--c-gas-cold))`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="2560" height="1570" viewBox="0 0 2560 1570" version="1.1" overflow="hidden" data-box-radius="14px" data-box-fill="${t.box}" data-box-stroke="${t.boxLine}" data-box-stroke-width="2px" data-text-color="${t.txt}" data-label-color="${t.lbl}" data-own-state-style="true" data-run-map='${JSON.stringify(RUN_MAP)}' data-temp-vars='${JSON.stringify(TEMP_VARS)}' data-reverse='${JSON.stringify(REVERSE)}'>
<title>Daikin Heat Pump - ${t.name}</title>
<style>
.leader{fill:none;stroke:${t.line};stroke-opacity:.5}
.fans-two,svg:has(#fans-two[data-state="on"]) .fans-one{display:none}
svg:has(#fans-two[data-state="on"]) .fans-two{display:inline}

/* ---- colours: the card sets --k-* (0..1) from the measuring points, this block turns them into colours ----
   Water circuit (all in k-space, linear in the temperature):
   - condenser outlet = flow temperature (vorlauf)
   - tank coil: the water in it exchanges heat with the tank while it passes through. Without flow (mixer 0 %) it stands still and has
     the tank temperature everywhere. With flow it enters with the flow temperature (Tv) and relaxes exponentially towards the tank
     temperature; the faster it flows, the less it relaxes (remainder at the exit 0.4 * m^2, so 40 % at full flow).
     The two pipes leaving the tank blend from the coil temperature at the tank wall into the temperature of the pipe they join
     (tee / valve) - no water exchange outside the tank.
   - DHW valve mixes the direct flow and the coil outlet by the mixer position (flow past the tank is not influenced by the tank)
   - behind the backup heater the sensor TvBH measures the flow into the BPV
   - BPV: bypass share goes straight back; the rest runs through the floor and returns cooler.
     The return sensor sits behind the junction, so the floor return follows from the energy balance. */
svg{--c-gas-cold:${t.cold};--c-gas-hot:${t.hot};--p0:${PAL[0]};--p1:${PAL[1]};--p2:${PAL[2]};
  --col-hotgas:var(--c-gas-hot);--col-hotgas-cond:var(--c-gas-hot);--col-evap:var(--c-gas-cold);--col-liquid:var(--c-gas-cold);
  --col-vorlauf:${PAL[1]};--col-vorlauf-bh:${PAL[1]};--col-ruecklauf:${PAL[0]};--col-coilin:${PAL[1]};--col-coilmid:${PAL[1]};--col-coilout:${PAL[1]};--col-valve:${PAL[1]};--col-floorret:${PAL[0]};--col-speicher:${PAL[1]}}
@supports (color:color-mix(in oklab,red,blue)){svg{
  --k-rin:clamp(0, var(--k-mischer,.5)*3, 1);
  --k-rout:calc(.4*var(--k-mischer,.5)*var(--k-mischer,.5));
  --k-rmid:calc((var(--k-rin) + var(--k-rout))/2);
  --k-coilin:calc(var(--k-speicher-p,.5) + var(--k-rin)*(var(--k-vorlauf,.6) - var(--k-speicher-p,.5)));
  --k-coilmid:calc(var(--k-speicher-p,.5) + var(--k-rmid)*(var(--k-vorlauf,.6) - var(--k-speicher-p,.5)));
  --k-coilout:calc(var(--k-speicher-p,.5) + var(--k-rout)*(var(--k-vorlauf,.6) - var(--k-speicher-p,.5)));
  --k-valve:calc((1 - var(--k-mischer,.5))*var(--k-vorlauf,.6) + var(--k-mischer,.5)*var(--k-coilout));
  --k-floorret:clamp(0, var(--k-ruecklauf,.2) - var(--k-bypass,.2)*(var(--k-vorlauf-bh,.6) - var(--k-ruecklauf,.2))/max(1 - var(--k-bypass,.2), .05), 1);
  --col-hotgas:${gas("var(--k-hotgas,1)")};
  --col-hotgas-cond:${gas("var(--k-hotgas-cond,1)")};
  --col-evap:${gas("var(--k-evap,0)")};
  --col-liquid:${gas("var(--k-liquid,.15)")};
  --col-vorlauf:${pal("var(--k-vorlauf,.6)")};
  --col-vorlauf-bh:${pal("var(--k-vorlauf-bh,.6)")};
  --col-ruecklauf:${pal("var(--k-ruecklauf,.2)")};
  --col-coilin:${pal("var(--k-coilin)")};
  --col-coilmid:${pal("var(--k-coilmid)")};
  --col-coilout:${pal("var(--k-coilout)")};
  --col-valve:${pal("var(--k-valve)")};
  --col-floorret:${pal("var(--k-floorret)")};
  --col-speicher:${pal("var(--k-speicher,.5)")}}}
@supports (width:calc(sqrt(4)*1px)){svg{--k-rmid:sqrt(calc(var(--k-rin)*var(--k-rout)))}}
/* background: the card may override colour / opacity (--bg-color, --bg-opacity) or hide it (data-bg="off") */
#background{fill:var(--bg-color,${t.bg});fill-opacity:var(--bg-opacity,1)}
svg[data-bg="off"] #background{display:none}
.bub{fill:var(--col-evap)}
.tank-water{fill:var(--col-speicher);fill-opacity:.3;stroke:var(--col-speicher);stroke-opacity:.9;stroke-width:2}

/* ---- animations (CSS, so that they can be paused); the card only sets data-state on the groups ---- */
.flow{animation:flow 4.2s linear infinite}
@keyframes flow{from{stroke-dashoffset:calc(28px + var(--ph,0px))}to{stroke-dashoffset:var(--ph,0px)}}
.spin{animation-name:spin;animation-duration:calc(4s / max(var(--k-fan,.333), .02));animation-timing-function:linear;animation-iteration-count:infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.stripes{animation:stripe 2.4s linear infinite}
.stripes.rev{animation-direction:reverse}
@keyframes stripe{to{transform:translate(14px,0)}}
.blink{animation:blink 3.6s ease-in-out infinite;stroke-opacity:.2}
.blink.b2{animation-delay:.9s}
@keyframes blink{0%,100%{stroke-opacity:.2}50%{stroke-opacity:1}}
.bub{transform-box:fill-box;transform-origin:center;animation:bub 14.7s linear infinite;fill-opacity:0}
@keyframes bub{0%{transform:translateX(0) scale(1);fill-opacity:0}8%{fill-opacity:.9}100%{transform:translateX(-98px) scale(5.333);fill-opacity:0}}
/* important: later rules with the animation shorthand would set it back to running */
[data-state="off"] *,[data-state="unknown"] *{animation-play-state:paused !important}
/* animations: false in the card config freezes everything */
svg[data-animations="off"] *{animation-play-state:paused !important}

/* ---- look of the states ---- */
#compressor-symbol,#pump-symbol,#eev-symbol{transition:filter .4s}
#compressor-symbol[data-state="off"],#compressor-symbol[data-state="unknown"],#pump-symbol[data-state="off"],#pump-symbol[data-state="unknown"]{filter:grayscale(1) opacity(.55)}
#buh-rod,#buh-rod-glow,#buh-control{transition:fill .4s,stroke .4s}
#buh-schema[data-state="off"] #buh-rod,#buh-schema[data-state="unknown"] #buh-rod{fill:${S.idle}}
#buh-schema[data-state="off"] #buh-rod-glow,#buh-schema[data-state="unknown"] #buh-rod-glow{stroke:${S.idle}}
#buh-schema[data-state="on"] #buh-control{fill:${S.on}}
#buh-schema[data-state="off"] #buh-control,#buh-schema[data-state="unknown"] #buh-control{fill:${S.idle}}
#eev-body{transition:fill .3s,stroke .3s}
#eev-symbol[data-state="on"] #eev-body{fill:${S.glowFill};fill-opacity:.3;stroke:${S.glowStroke};stroke-opacity:1;stroke-width:2.5}
#eev-symbol[data-state="on"]{filter:drop-shadow(0 0 3px ${S.glow})}
text[data-state="na"],text[data-state="unavailable"]{fill:${S.na};font-size:30px}
text[data-state="on"]{fill:${S.on}}
text[data-state="off"]{fill:${S.off}}
text[data-state="error"]{fill:${S.err}}
text[data-state="action"]{fill:${S.on}}

/* ---- 4-way valve ---- */
.fw-rev{display:none}
${REV} .fw-rev{display:inline}
${REV} .fw-fwd{display:none}
${REV} .turn{animation-direction:reverse}
.bub.r{animation-name:bubr;fill:var(--col-liquid)}
@keyframes bubr{0%{transform:translateX(0) scale(1);fill-opacity:0}8%{fill-opacity:.9}100%{transform:translateX(98px) scale(5.333);fill-opacity:0}}
#eev-body{transform-box:fill-box;transform-origin:center;transition:fill .3s,stroke .3s,transform .4s}
${REV} #eev-body{transform:scaleX(-1)}
#fourway-symbol{transition:filter .4s}
svg:has(#fw-heat[data-state="unknown"]) #fourway-symbol{filter:grayscale(1) opacity(.55)}
svg{--col-cline:var(--col-evap);--col-suct:var(--col-evap);--col-e0:var(--col-hotgas);--col-e1:var(--col-hotgas-cond)}
${REV}{--col-cline:var(--col-hotgas);--col-suct:var(--col-liquid);--col-e0:var(--col-liquid);--col-e1:var(--col-liquid)}
#fw-rotor{transition:transform .9s ease-in-out}
#fw-rotor path{transition:stroke .9s}
${REV} #fw-rotor{transform:rotate(90deg)}
.orbit{animation:spin 2.4s linear infinite}
#compressor-symbol .stripes{animation-duration:4.8s}
</style>
<rect id="background" width="2560" height="1570" fill="${t.bg}"/>
<g id="layout-art" transform="scale(${ART})">${art}
</g>
${boxes.groups}
</svg>
`;
}
