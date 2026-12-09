import { localize } from "./localize";
import type { HassEntity, HomeAssistant } from "./types";
import type { ValueSpec } from "./values";

export type TextState = "normal" | "unavailable" | "error";

export interface FormattedValue {
  text: string;
  state: TextState;
}

const NUMERIC_DOMAINS = new Set(["sensor", "number", "input_number"]);

/** Factors from the power units of Home Assistant to kW. */
const TO_KILOWATTS: Readonly<Record<string, number>> = {
  mW: 1e-6,
  W: 1e-3,
  kW: 1,
  MW: 1e3,
  GW: 1e6,
};

/** A power entity in kW, or undefined without a number or a power unit. */
export function kilowatts(entity: HassEntity | undefined): number | undefined {
  const value = numericState(entity);
  const unit = entity?.attributes.unit_of_measurement;
  const factor = typeof unit === "string" ? TO_KILOWATTS[unit] : undefined;
  return value !== undefined && factor !== undefined
    ? value * factor
    : undefined;
}

const isUnavailable = (state: string): boolean =>
  state === "unknown" || state === "unavailable";

/** Return the number of a numeric state, otherwise undefined. */
export function numericState(
  entity: HassEntity | undefined,
): number | undefined {
  if (!entity || isUnavailable(entity.state) || entity.state.trim() === "") {
    return undefined;
  }
  const value = Number(entity.state);
  return Number.isFinite(value) ? value : undefined;
}

/**
 * Text of a value. Numbers get the fixed decimals of the schematic and the unit
 * of the entity; other states are shown as Home Assistant translates them.
 */
export function formatValue(
  hass: HomeAssistant,
  entity: HassEntity,
  spec: ValueSpec,
): FormattedValue {
  const language = hass.locale?.language ?? hass.language;
  if (isUnavailable(entity.state)) {
    return spec.dashUnknown
      ? { text: "---", state: "normal" }
      : { text: localize(language, "state.unavailable"), state: "unavailable" };
  }
  const domain = entity.entity_id.split(".")[0] ?? "";
  if (domain === "climate" && spec.climate)
    return climateTemperature(hass, entity, spec, language);
  const number = numericState(entity);
  if (number !== undefined && NUMERIC_DOMAINS.has(domain)) {
    let value = number;
    let unit = entity.attributes.unit_of_measurement;
    const factor = typeof unit === "string" ? TO_KILOWATTS[unit] : undefined;
    if (spec.kilowatts && factor !== undefined) {
      value = number * factor;
      unit = "kW";
    }
    const text = new Intl.NumberFormat(language, {
      minimumFractionDigits: spec.digits,
      maximumFractionDigits: spec.digits,
    }).format(value);
    return {
      text: typeof unit === "string" && unit ? `${text} ${unit}` : text,
      state: "normal",
    };
  }
  // on/off of a switch (or of a binary sensor the value allows) in the
  // language of the dashboard: Home Assistant's
  // own text needs the translations of the switch domain, which the page may
  // not have loaded
  if (
    (domain === "switch" ||
      domain === "input_boolean" ||
      (domain === "binary_sensor" && spec.onOff)) &&
    (entity.state === "on" || entity.state === "off")
  )
    return {
      text: localize(language, `state.${entity.state}`),
      state: "normal",
    };
  const short = spec.short?.[entity.state];
  if (short)
    return { text: localize(language, `short.${short}`), state: "normal" };
  return {
    text: hass.formatEntityState?.(entity) ?? entity.state,
    state: "normal",
  };
}

/**
 * Current or target temperature of a thermostat from its attributes, in the
 * temperature unit of Home Assistant; "---" without a value. With a range
 * (heat_cool) the target is "low–high".
 */
function climateTemperature(
  hass: HomeAssistant,
  entity: HassEntity,
  spec: ValueSpec,
  language: string,
): FormattedValue {
  const format = (value: unknown): string | undefined =>
    typeof value === "number" && Number.isFinite(value)
      ? new Intl.NumberFormat(language, {
          minimumFractionDigits: spec.digits,
          maximumFractionDigits: spec.digits,
        }).format(value)
      : undefined;
  const attributes = entity.attributes;
  let text: string | undefined;
  if (spec.climate === "current") {
    text = format(attributes.current_temperature);
  } else {
    text = format(attributes.temperature);
    const low = format(attributes.target_temp_low);
    const high = format(attributes.target_temp_high);
    if (text === undefined && low !== undefined && high !== undefined)
      text = `${low}–${high}`;
  }
  if (text === undefined) return { text: "---", state: "normal" };
  const unit = hass.config?.unit_system?.temperature ?? "°C";
  return { text: `${text} ${unit}`, state: "normal" };
}

/**
 * Index of the decimal separator in a formatted number, or -1. Used to align
 * the rows of a box at the separator.
 */
export function separatorIndex(text: string): number {
  return text.search(/[,.]\d/);
}
