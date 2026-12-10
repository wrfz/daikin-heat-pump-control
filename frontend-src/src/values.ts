// Boxes of the schematic and how their values are shown. The SVG layouts mark
// the value rectangles with `data-value` and the label rectangles with
// `data-label`; this table adds what the layout does not describe.

export interface GroupSpec {
  /** Element ID of the group in the layout. */
  id: string;
  /** Font size of the values. */
  fontSize?: number;
  /** Vertical offset of the text from the middle of its rectangle. */
  offset?: number;
  /** Values start at the left edge of their rectangle. */
  alignLeft?: boolean;
  /** The group is a framed box (otherwise only text on the drawing). */
  framed?: boolean;
  /** Rows follow the info box order of the integration. */
  info?: boolean;
}

export interface ValueSpec {
  /** Fixed number of decimals of numeric values. */
  digits: number;
  /** Show "---" instead of "not available" (values of some operating states). */
  dashUnknown?: boolean;
  /** Hide the row while the value is unknown (values of one side of the refrigerant circuit). */
  hideUnknown?: boolean;
  /** Short texts of states whose Home Assistant translation does not fit the box: state -> key in "short". */
  short?: Readonly<Record<string, string>>;
  /** A button: the row shows the text "action.<value ID>" and a double click presses it. */
  press?: boolean;
  /** Temperature a thermostat (climate entity) gives for the value. */
  climate?: "current" | "target";
  /** A binary sensor shown instead (pump running) says on/off in the texts of the dashboard. */
  onOff?: boolean;
  /** A power: shown in kW whatever unit the entity has. */
  kilowatts?: boolean;
}

const BOX = { framed: true } as const;

export const GROUPS: readonly GroupSpec[] = [
  { id: "TA", ...BOX },
  { id: "TA2", ...BOX },
  { id: "EEV", ...BOX },
  { id: "Kondensat", ...BOX },
  { id: "Umwaelzpumpe", ...BOX },
  { id: "Durchfluss", ...BOX },
  { id: "Ruecklauf", ...BOX },
  { id: "Verdampfer", ...BOX },
  { id: "hot_gas", ...BOX },
  { id: "Kondensation", ...BOX },
  { id: "hot_gas_condenser", ...BOX },
  { id: "Spreizung", ...BOX },
  { id: "Vorlauf", ...BOX },
  { id: "Vorlauf-Soll", ...BOX },
  { id: "Druck", ...BOX },
  { id: "Vorlauf-BH", ...BOX },
  { id: "Luefter", ...BOX },
  { id: "Verdichter", ...BOX },
  { id: "Speicher", ...BOX },
  { id: "Speicher-Soll", ...BOX },
  { id: "buh", ...BOX },
  { id: "Abtauen", ...BOX },
  { id: "dhw_run", ...BOX, fontSize: 46 },
  { id: "DHW-Valve", fontSize: 40 },
  { id: "BPV-Valve", fontSize: 40 },
  { id: "Info", ...BOX, fontSize: 40, alignLeft: true, info: true },
];

/**
 * Values of the info box shown in one row when both are chosen: first value ->
 * second value and the key of the common label ("info.<key>"). The row takes
 * the place of the one chosen first.
 */
export const INFO_PAIRS: Readonly<Record<string, readonly [string, string]>> = {
  error_code: ["system_diagnosis", "status"],
  thermal_power: ["electric_power", "power"],
  room_temperature: ["room_setpoint", "room"],
};

export const DEFAULT_FONT_SIZE = 56;
export const LABEL_FONT_SIZE = 35;
export const DEFAULT_OFFSET = 6;

const ONE = { digits: 1 } as const;
const WHOLE = { digits: 0 } as const;
const STATE_DEPENDENT = { digits: 1, dashUnknown: true } as const;
const CIRCUIT_SIDE = { digits: 1, hideUnknown: true } as const;
const POWER = { digits: 1, kilowatts: true } as const;

/** Values shown as text, by value ID. */
export const VALUES: Readonly<Record<string, ValueSpec>> = {
  temperature_outside: ONE,
  ta2: ONE,
  expansion_valve: WHOLE,
  liquid_temperature: ONE,
  subcooling: STATE_DEPENDENT,
  // the pump speed, or whether the pump runs on units without the speed
  circulation_pump: { digits: 0, onOff: true },
  flow_rate: WHOLE,
  tr: ONE,
  evaporator_temperature: ONE,
  hot_gas_temperature: ONE,
  discharge_superheat: STATE_DEPENDENT,
  evaporating_temperature: CIRCUIT_SIDE,
  refrigerant_low_pressure: CIRCUIT_SIDE,
  hot_gas_condenser: ONE,
  condensing_temperature: CIRCUIT_SIDE,
  refrigerant_high_pressure: CIRCUIT_SIDE,
  temperature_spread: ONE,
  temperature_spread_second: ONE,
  tv: ONE,
  target_supply_temperature: ONE,
  water_pressure: ONE,
  tvbh: ONE,
  tv_uart: ONE,
  tr_uart: ONE,
  tvbh_uart: ONE,
  fan_speed: WHOLE,
  compressor_speed: WHOLE,
  hot_water_temperature: ONE,
  hot_water_setpoint: ONE,
  backup_heater_power: POWER,
  dhw_mixer_position: WHOLE,
  bypass_valve: WHOLE,
  error_code: ONE,
  system_diagnosis: ONE,
  room_thermostat: ONE,
  operating_mode: ONE,
  mode_of_operating: { ...ONE, short: { hot_water: "hot_water" } },
  thermal_power: POWER,
  electric_power: POWER,
  // "---" while the compressor does not run steadily
  // the EER while cooling
  cop: { digits: 1, dashUnknown: true },
  room_temperature: { ...ONE, climate: "current" },
  room_setpoint: { ...ONE, climate: "target" },
  dhw_run: { digits: 0, press: true },
  defrost_count_today: WHOLE,
  defrost_count_season: WHOLE,
};

/**
 * Values with a smoothed entity and an instant one (`<value>_raw`). The
 * dashboard shows one of them or both (data.smoothing); `<value>_second` is
 * the smoothed value next to the instant one.
 */
export const SMOOTHED_VALUES: readonly string[] = [
  "temperature_spread",
  "thermal_power",
  "cop",
  "eer",
];
export const SECOND = "_second";
/** Mark of the smoothed value next to the instant one. */
export const SMOOTHED_MARK = "~";

/** State of the error code without an error. */
export const NO_ERROR = "no_error";

/** State of the system diagnosis without a finding. */
export const DIAGNOSIS_OK = "ok";
