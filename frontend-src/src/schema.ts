// The schematic: an SVG layout filled with the values of Home Assistant.

import { composeColor } from "./appearance";
import { formatValue, numericState, separatorIndex } from "./format";
import { localize } from "./localize";
import { apply, invert, multiply, toRoot, type Matrix } from "./matrix";
import type { Appearance, DashboardData, HomeAssistant } from "./types";
import {
  DEFAULT_FONT_SIZE,
  DEFAULT_OFFSET,
  GROUPS,
  INFO_PAIRS,
  LABEL_FONT_SIZE,
  DIAGNOSIS_OK,
  NO_ERROR,
  SECOND,
  SMOOTHED_MARK,
  SMOOTHED_VALUES,
  VALUES,
  type GroupSpec,
} from "./values";

const NS = "http://www.w3.org/2000/svg";

interface RunRule {
  id: string;
  mode: "on" | "gt0" | "ge" | "eq";
  value?: string | string[];
}

interface TempRule {
  id: string | string[];
  min: number;
  max: number;
}

interface Row {
  value: string | null;
  /** Value shown instead while the refrigerant circuit runs backwards. */
  reversed: string | null;
  rect: SVGRectElement;
  height: number;
  text?: SVGTextElement;
  /** Name of the value in the word column. */
  word?: SVGTextElement;
  /** Bus of the value, left of it (rows of flow and return). */
  tag?: SVGTextElement;
  divider?: SVGLineElement;
}

interface Shown {
  row: Row;
  value: string;
  entity: HassEntity;
  /** Second value of an info pair, shown in the same row. */
  partner?: { value: string; entity: HassEntity; label: string };
  /** Smoothed value next to the instant one (info box). */
  second?: HassEntity;
}

interface Leader {
  path: SVGPathElement;
  // Start point in the coordinates of the group, end point as in the layout.
  start: [number, number];
  end: string;
  toPath: Matrix;
}

interface Group {
  spec: GroupSpec;
  element: SVGGElement;
  frame?: SVGRectElement;
  top: number;
  slots: number[];
  rows: Row[];
  separator?: number;
  /** x of the word column (rows name their values on the left). */
  words?: number;
  /** Space between the word column and the values. */
  wordGap?: number;
  /** Left end of the tag column and how far the values move without a tag. */
  tagX?: number;
  tagShift?: number;
  /** How far a tag moves down to stand on the baseline of the value. */
  tagY: number;
  /** How far the values move right: the tag column while no tag is shown. */
  shift: number;
  /** The box keeps its right edge when it fits its width to its rows. */
  anchorRight: boolean;
  /** Left edge and width of the box in the layout. */
  left: number;
  width: number;
  /** Texts the width was last fitted to and the fitted geometry. */
  fit?: { texts: string; left: number; width: number; separator: string };
  hasLabel: boolean;
  /** Text of the label row, centred in the box. */
  labelText?: SVGTextElement;
  /** Rect of the label row while the box has no frame. */
  labelRect?: Element;
  leaders: SVGPathElement[];
  bottomLeaders: Leader[];
}

interface LayoutStyle {
  radius?: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: string;
  text?: string;
  label?: string;
  ownStates: boolean;
}

const num = (element: Element, name: string): number =>
  parseFloat(element.getAttribute(name) ?? "0") || 0;

const create = <K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Record<string, string> = {},
): SVGElementTagNameMap[K] => {
  const element = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  return element;
};

// The schematic is updated with every state change of Home Assistant. Only
// real changes are written: each write makes the browser restyle and repaint
// the large SVG, which flickers on phones.
const setAttr = (element: Element, name: string, value: string): void => {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
};

const removeAttr = (element: Element, name: string): void => {
  if (element.hasAttribute(name)) element.removeAttribute(name);
};

const setStyle = (element: SVGElement, name: string, value: string): void => {
  if (element.style.getPropertyValue(name) !== value)
    element.style.setProperty(name, value);
};

const removeStyle = (element: SVGElement, name: string): void => {
  if (element.style.getPropertyValue(name) !== "")
    element.style.removeProperty(name);
};

const show = (element: Element | undefined, visible: boolean): void => {
  if (element)
    setStyle(element as SVGElement, "display", visible ? "" : "none");
};

// Content last written by setText, to skip unchanged texts.
const written = new WeakMap<Element, string>();

const parseJson = <T>(svg: Element, name: string): Record<string, T> => {
  try {
    return JSON.parse(svg.getAttribute(name) ?? "{}") as Record<string, T>;
  } catch {
    return {};
  }
};

const parseRule = (svg: Element, name: string): RunRule | undefined => {
  try {
    const rule = JSON.parse(svg.getAttribute(name) ?? "null") as RunRule | null;
    return rule ?? undefined;
  } catch {
    return undefined;
  }
};

// "on" when the rule holds, "off" when not, "unknown" without a known state.
// Mode "on" also holds for a number above 0 (a speed instead of a status).
const ruleState = (
  rule: RunRule,
  stateOf: (id: string) => { state: string } | undefined,
): "on" | "off" | "unknown" => {
  const state = stateOf(rule.id)?.state;
  if (state === undefined || state === "unknown" || state === "unavailable")
    return "unknown";
  const values = Array.isArray(rule.value) ? rule.value : [rule.value];
  const hit =
    rule.mode === "gt0"
      ? parseFloat(state) > 0
      : rule.mode === "ge"
        ? parseFloat(state) >= parseFloat(String(values[0]))
        : rule.mode === "eq"
          ? values.includes(state)
          : state === "on" || parseFloat(state) > 0;
  return hit ? "on" : "off";
};

const parseLine = (d: string): number[] =>
  (d.match(/-?[\d.]+/g) ?? []).map(Number);

export class Schema {
  readonly svg: SVGSVGElement;
  private readonly style: LayoutStyle;
  private readonly groups: Group[] = [];
  private readonly runMap: Record<string, RunRule>;
  private readonly tempVars: Record<string, TempRule>;
  // The refrigerant circuit runs backwards (defrost, cooling) while this holds.
  private readonly reverse: RunRule | undefined;
  // The heat pump cools: the row of the COP shows the EER.
  private cooling = false;

  constructor(
    source: string,
    appearance: Appearance,
    private readonly language: string,
  ) {
    const parsed = new DOMParser().parseFromString(source, "image/svg+xml");
    const root = parsed.documentElement;
    if (root.tagName.toLowerCase() !== "svg")
      throw new Error("Not an SVG layout");
    this.svg = document.importNode(root, true) as unknown as SVGSVGElement;
    this.svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    this.svg.setAttribute(
      "data-animations",
      appearance.animations === false ? "off" : "on",
    );
    this.style = this.layoutStyle(appearance);
    this.runMap = parseJson<RunRule>(this.svg, "data-run-map");
    this.tempVars = parseJson<TempRule>(this.svg, "data-temp-vars");
    this.reverse = parseRule(this.svg, "data-reverse");
    for (const spec of GROUPS) {
      const element = this.find(spec.id) as SVGGElement | null;
      if (element) this.groups.push(this.buildGroup(spec, element));
    }
  }

  private find(id: string): Element | null {
    return this.svg.querySelector(`[id="${id}"]`);
  }

  private layoutStyle(appearance: Appearance): LayoutStyle {
    const attr = (name: string): string | undefined =>
      this.svg.getAttribute(name) ?? undefined;
    const style: LayoutStyle = {
      radius: attr("data-box-radius"),
      fill: attr("data-box-fill"),
      stroke: attr("data-box-stroke"),
      strokeWidth: attr("data-box-stroke-width"),
      text: attr("data-text-color"),
      label: attr("data-label-color"),
      ownStates: this.svg.hasAttribute("data-own-state-style"),
    };
    const { box, text, background } = appearance;
    style.fill =
      composeColor(box?.fill, box?.fill_opacity, style.fill) ?? style.fill;
    style.stroke =
      composeColor(box?.border, box?.border_opacity, style.stroke) ??
      style.stroke;
    style.text =
      composeColor(text?.value_color, undefined, undefined) ?? style.text;
    style.label =
      composeColor(text?.label_color, undefined, undefined) ?? style.label;
    if (background?.show === false) {
      this.svg.setAttribute("data-bg", "off");
    } else {
      const color = composeColor(background?.color, undefined, undefined);
      if (color) this.svg.style.setProperty("--bg-color", color);
      if (background?.opacity !== undefined) {
        const opacity = Math.min(100, Math.max(0, background.opacity)) / 100;
        this.svg.style.setProperty("--bg-opacity", String(opacity));
      }
    }
    return style;
  }

  private boxStyle(rect: Element, fill: string): void {
    rect.setAttribute("fill", fill);
    rect.setAttribute("stroke", this.style.stroke ?? "#000000");
    rect.setAttribute("stroke-width", this.style.strokeWidth ?? "2px");
    if (this.style.radius !== undefined) {
      rect.setAttribute("rx", this.style.radius);
      rect.setAttribute("ry", this.style.radius);
    }
  }

  private buildGroup(spec: GroupSpec, element: SVGGElement): Group {
    const rects = [...element.querySelectorAll("rect")];
    const label = element.querySelector("rect[data-label]");
    const rowRects = rects
      .filter(
        (rect) => rect.hasAttribute("data-value") || /_val(ue)?$/.test(rect.id),
      )
      .sort((a, b) => num(a, "y") - num(b, "y"));
    const top = Math.min(...rects.map((rect) => num(rect, "y")));
    const rounded = parseFloat(this.style.radius ?? "0") > 0;
    const fill = this.style.fill ?? "none";
    const group: Group = {
      spec,
      element,
      top,
      slots: rowRects.map((rect) => num(rect, "y")),
      rows: [],
      hasLabel: label !== null,
      anchorRight: element.getAttribute("data-anchor") === "right",
      left: Math.min(...rects.map((rect) => num(rect, "x"))),
      width:
        Math.max(...rects.map((rect) => num(rect, "x") + num(rect, "width"))) -
        Math.min(...rects.map((rect) => num(rect, "x"))),
      leaders: [
        ...this.svg.querySelectorAll<SVGPathElement>(
          `path[data-box="${spec.id}"]`,
        ),
      ],
      bottomLeaders: [],
      shift: 0,
      tagY: num(element, "data-tag-y"),
    };
    const separator = parseFloat(element.getAttribute("data-sep") ?? "");
    if (Number.isFinite(separator)) group.separator = separator;
    const words = parseFloat(element.getAttribute("data-words") ?? "");
    if (Number.isFinite(words)) group.words = words;
    const gap = parseFloat(element.getAttribute("data-word-gap") ?? "");
    if (Number.isFinite(gap)) group.wordGap = gap;
    const tagX = parseFloat(element.getAttribute("data-tag-x") ?? "");
    if (Number.isFinite(tagX)) group.tagX = tagX;
    const tagShift = parseFloat(element.getAttribute("data-tag-shift") ?? "");
    if (Number.isFinite(tagShift)) group.tagShift = tagShift;

    if (spec.framed && rounded) {
      const left = Math.min(...rects.map((rect) => num(rect, "x")));
      const right = Math.max(
        ...rects.map((rect) => num(rect, "x") + num(rect, "width")),
      );
      const bottom = Math.max(
        ...rects.map((rect) => num(rect, "y") + num(rect, "height")),
      );
      const frame = create("rect", {
        id: `${spec.id}_rect`,
        x: String(left),
        y: String(top),
        width: String(right - left),
        height: String(bottom - top),
      });
      this.boxStyle(frame, fill);
      element.insertBefore(frame, element.firstChild);
      group.frame = frame;
    }
    if (label) {
      const text = this.createText(label, LABEL_FONT_SIZE);
      text.setAttribute("fill", this.style.label ?? "#808080");
      text.setAttribute("x", String(num(label, "x") + num(label, "width") / 2));
      text.setAttribute(
        "y",
        String(num(label, "y") + num(label, "height") / 2 + 3),
      );
      text.setAttribute("text-anchor", "middle");
      text.textContent = localize(
        this.language,
        `label.${label.getAttribute("data-label") ?? ""}`,
      );
      element.appendChild(text);
      group.labelText = text;
      if (group.frame) label.remove();
      else {
        this.boxStyle(label, fill);
        group.labelRect = label;
      }
    }
    rowRects.forEach((rect, index) => {
      const row: Row = {
        value: rect.getAttribute("data-value"),
        reversed: rect.getAttribute("data-value-reversed"),
        rect,
        height: num(rect, "height"),
      };
      if (spec.framed) {
        if (group.frame) {
          rect.setAttribute("fill", "none");
          rect.setAttribute("stroke", "none");
          if (label || spec.info || index > 0) {
            row.divider = create("line", {
              x1: String(num(rect, "x")),
              x2: String(num(rect, "x") + num(rect, "width")),
              stroke: this.style.stroke ?? "#000000",
              "stroke-width": "1.5",
              "stroke-opacity": "0.6",
            });
            element.appendChild(row.divider);
          }
        } else {
          this.boxStyle(rect, fill);
        }
      }
      if (row.value) {
        row.text = this.createText(rect, spec.fontSize ?? DEFAULT_FONT_SIZE);
        row.text.id = `${rect.id}_text`;
        element.appendChild(row.text);
        if (group.words !== undefined) {
          row.word = this.createText(rect, LABEL_FONT_SIZE);
          row.word.id = `${rect.id}_word`;
          row.word.setAttribute("fill", this.style.label ?? "#808080");
          row.word.setAttribute("x", String(group.words));
          element.appendChild(row.word);
        }
        if (rect.hasAttribute("data-tag") && group.tagX !== undefined) {
          row.tag = this.createText(rect, LABEL_FONT_SIZE / 2);
          row.tag.id = `${rect.id}_tag`;
          row.tag.setAttribute("fill", this.style.label ?? "#808080");
          row.tag.setAttribute("x", String(group.tagX));
          element.appendChild(row.tag);
        }
      }
      group.rows.push(row);
    });
    group.bottomLeaders = this.bottomLeaders(group);
    return group;
  }

  private bottomLeaders(group: Group): Leader[] {
    const inside = [
      ...group.element.querySelectorAll<SVGPathElement>(
        'path[data-edge="bottom"]',
      ),
    ];
    const outside = group.leaders.filter(
      (path) => path.getAttribute("data-edge") === "bottom",
    );
    const groupToRoot = toRoot(group.element, this.svg);
    return [...inside, ...outside].map((path) => {
      const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = parseLine(
        path.getAttribute("d") ?? "",
      );
      const toPath = inside.includes(path)
        ? ([1, 0, 0, 1, 0, 0] as Matrix)
        : multiply(invert(toRoot(path, this.svg)), groupToRoot);
      return {
        path,
        start: apply(invert(toPath), x1, y1),
        end: `${x2} ${y2}`,
        toPath,
      };
    });
  }

  private createText(box: Element, fontSize: number): SVGTextElement {
    // The middle of the text on y: moved down by half the x-height of Roboto.
    // Not dominant-baseline: WebKit (every browser on iOS) does not pass it on
    // to the tspans of a value aligned at its decimal point or of a pair.
    const text = create("text", {
      dy: MIDDLE_DY,
      "stroke-width": "1",
      "font-size": String(fontSize),
    });
    const transform = box.getAttribute("transform");
    if (transform) text.setAttribute("transform", transform);
    return text;
  }

  /** Show the current states. */
  update(hass: HomeAssistant, data: DashboardData): void {
    const entityOf = (id: string): string | undefined => data.entities[id];
    const entityState = (id: string) => {
      const entityId = entityOf(id);
      return entityId ? hass.states[entityId] : undefined;
    };
    const reversed =
      this.reverse !== undefined &&
      ruleState(this.reverse, entityState) === "on";
    this.cooling =
      entityState("mode_of_operating")?.state === "cooling" &&
      entityState(EER) !== undefined;
    const smoothing = data.smoothing ?? "smoothed";
    const stateOf = (id: string) =>
      shownState(id, entityState, smoothing, this.cooling);
    for (const group of this.groups)
      this.updateGroup(group, hass, data, stateOf, reversed);
    this.updateRunMap(stateOf);
    this.updateTempVars(stateOf);
    this.updateValves(stateOf);
    this.updateDefrostBadge(stateOf);
    for (const symbol of this.svg.querySelectorAll("[data-more-info]")) {
      const entityId = entityOf(symbol.getAttribute("data-more-info") ?? "");
      if (entityId && hass.states[entityId]) {
        setAttr(symbol, "data-entity", entityId);
        setAttr(symbol, "cursor", "pointer");
      } else {
        removeAttr(symbol, "data-entity");
        removeAttr(symbol, "cursor");
      }
    }
  }

  private updateGroup(
    group: Group,
    hass: HomeAssistant,
    data: DashboardData,
    stateOf: (id: string) => HassEntity | undefined,
    reversed: boolean,
  ): void {
    let visible: Shown[] = [];
    for (const row of group.rows) {
      const value = reversed && row.reversed ? row.reversed : row.value;
      const entity = value !== null ? stateOf(value) : undefined;
      const hidden =
        entity?.state === "unknown" &&
        VALUES[value ?? ""]?.hideUnknown === true;
      if (value !== null && entity && !hidden)
        visible.push({ row, value, entity });
    }
    if (group.spec.info) {
      // the chosen values in their order, buttons always below them
      const order = data.info;
      const rank = (value: string): number =>
        VALUES[value]?.press ? order.length : order.indexOf(value);
      visible = mergePairs(
        visible
          .filter((item) => rank(item.value) >= 0)
          .sort((a, b) => rank(a.value) - rank(b.value)),
      ).map((item) =>
        item.partner ? item : { ...item, second: stateOf(item.value + SECOND) },
      );
    }
    show(group.element, visible.length > 0);
    for (const path of group.leaders) show(path, visible.length > 0);
    for (const row of group.rows) {
      const shown = visible.some((item) => item.row === row);
      show(row.rect, shown);
      show(row.text, shown);
      show(row.word, shown);
      show(row.divider, shown);
      const tag =
        shown && row.value
          ? (data.buses?.[row.value] ??
            (row.value.endsWith(SECOND) ? SMOOTHED_MARK : ""))
          : "";
      if (row.tag) {
        const text = tag.toUpperCase();
        if (row.tag.textContent !== text) row.tag.textContent = text;
        show(row.tag, text !== "");
      }
    }
    if (visible.length === 0) return;
    // without a shown tag the values take the middle of the whole box
    const tagged = visible.some(({ row }) => row.tag?.textContent);
    group.shift = tagged ? 0 : (group.tagShift ?? 0);

    let bottom = group.top;
    visible.forEach(({ row, value, entity, partner, second }, index) => {
      const y = group.slots[index] ?? num(row.rect, "y");
      setAttr(row.rect, "y", String(y));
      if (row.divider) {
        setAttr(row.divider, "y1", String(y));
        setAttr(row.divider, "y2", String(y));
        show(row.divider, index > 0 || group.hasLabel);
      }
      if (row.text)
        this.updateText(group, row, row.text, value, y, hass, entity, {
          partner,
          second,
        });
      if (row.tag)
        setAttr(
          row.tag,
          "y",
          String(
            y +
              row.height / 2 +
              (group.spec.offset ?? DEFAULT_OFFSET) +
              group.tagY,
          ),
        );
      if (row.word) {
        const word = localize(this.language, `row.${value}`);
        if (row.word.textContent !== word) row.word.textContent = word;
        // centred on the same line as the value
        setAttr(
          row.word,
          "y",
          String(y + row.height / 2 + (group.spec.offset ?? DEFAULT_OFFSET)),
        );
      }
      bottom = y + row.height;
    });
    this.fitWords(group, visible);
    if (group.frame) {
      setAttr(group.frame, "height", String(bottom - group.top));
      for (const leader of group.bottomLeaders) {
        const [x, y] = apply(leader.toPath, leader.start[0], bottom);
        setAttr(
          leader.path,
          "d",
          `M${x.toFixed(2)} ${y.toFixed(2)} L${leader.end}`,
        );
      }
    }
  }

  /**
   * A box with a word column takes the width of what it shows: the widest
   * visible word, the gap and the widest visible value, in the language of the
   * user. Without text measurement the box keeps the width of the layout.
   * The geometry is applied on every update: the texts are placed anew each
   * time.
   */
  private fitWords(group: Group, visible: Shown[]): void {
    if (group.words === undefined || group.wordGap === undefined) return;
    // measuring makes the browser lay out the page: only for changed texts
    const texts = JSON.stringify(
      visible.map(({ row }) => [row.word?.textContent, row.text?.textContent]),
    );
    if (group.fit?.texts !== texts) {
      const fit = this.measureWords(group, visible);
      if (!fit) return;
      group.fit = { texts, ...fit };
    }
    const { left, width, separator } = group.fit;
    const margin = group.words - group.left;
    if (group.frame) {
      setAttr(group.frame, "x", String(left));
      setAttr(group.frame, "width", String(width));
    }
    if (group.labelRect) {
      setAttr(group.labelRect, "x", String(left));
      setAttr(group.labelRect, "width", String(width));
    }
    if (group.labelText)
      setAttr(group.labelText, "x", String(left + width / 2));
    for (const row of group.rows) {
      setAttr(row.rect, "x", String(left));
      setAttr(row.rect, "width", String(width));
      if (row.divider) {
        setAttr(row.divider, "x1", String(left));
        setAttr(row.divider, "x2", String(left + width));
      }
      if (row.word) setAttr(row.word, "x", String(left + margin));
      if (!row.text) continue;
      const parts = [...row.text.children];
      if (parts.length === 2) {
        for (const part of parts) setAttr(part, "x", separator);
      } else {
        setAttr(row.text, "x", separator);
      }
    }
  }

  /** Left edge, width and value column of a word box; undefined without measurement. */
  private measureWords(
    group: Group,
    visible: Shown[],
  ): { left: number; width: number; separator: string } | undefined {
    if (group.words === undefined || group.wordGap === undefined) return;
    const measure = (element: Element | null | undefined): number => {
      const text = element as SVGTextContentElement | null | undefined;
      return typeof text?.getComputedTextLength === "function"
        ? text.getComputedTextLength()
        : 0;
    };
    let word = 0;
    let head = 0;
    let tail = 0;
    for (const { row } of visible) {
      word = Math.max(word, measure(row.word));
      const parts = row.text?.children ?? [];
      if (parts.length === 2) {
        head = Math.max(head, measure(parts[0]));
        tail = Math.max(tail, measure(parts[1]));
      } else {
        tail = Math.max(tail, measure(row.text));
      }
    }
    if (word === 0) return;
    const margin = group.words - group.left;
    // never narrower than the label
    const width = Math.ceil(
      Math.max(
        margin + word + group.wordGap + head + tail + margin,
        margin + measure(group.labelText) + margin,
      ),
    );
    const left = group.left + (group.anchorRight ? group.width - width : 0);
    const separator = String(left + margin + word + group.wordGap + head);
    return { left, width, separator };
  }

  private updateText(
    group: Group,
    row: Row,
    text: SVGTextElement,
    value: string,
    y: number,
    hass: HomeAssistant,
    entity: HassEntity,
    { partner, second }: Pick<Shown, "partner" | "second"> = {},
  ): void {
    if (group.spec.info && partner) {
      this.updatePair(group, row, text, y, hass, { value, entity }, partner);
      return;
    }
    const spec = VALUES[value] ?? { digits: 1 };
    const formatted = formatValue(hass, entity, spec);
    let state: string = formatted.state;
    // A button has no value: its state is the time of the last press, "unknown"
    // before the first one. Only "unavailable" keeps it from being pressed.
    if (spec.press && entity.state !== "unavailable") {
      formatted.text = localize(this.language, `action.${value}`);
      state = "action";
    }
    // An error of the controller and a finding of the diagnosis show in red.
    state = this.valueState(value, entity, state);
    if (group.spec.info) {
      formatted.text += waiting(value, entity);
      if (second && numericState(entity) !== undefined) {
        const smoothed = formatValue(hass, second, spec);
        if (numericState(second) !== undefined)
          formatted.text = withSmoothed(formatted.text, smoothed.text);
      }
    }
    const label = value === COP && this.cooling ? EER : value;
    const content =
      group.spec.info && !spec.press
        ? `${localize(this.language, `info.${label}`)} ${formatted.text}`
        : spec.press && state !== "action"
          ? `${localize(this.language, `action.${value}`)}: ${formatted.text}`
          : formatted.text;
    // a tag column takes the left of the box: values are centred right of it
    const shift = group.shift - (group.tagShift ?? 0);
    const decimal =
      group.separator !== undefined ? group.separator + group.shift : undefined;
    const separator = state === "normal" ? decimal : undefined;
    this.setText(text, content, separator);
    // In a box with a word column the values start at the decimal column.
    const atSeparator =
      group.words !== undefined &&
      group.separator !== undefined &&
      (separator === undefined || separatorIndex(content) < 0);

    const rect = row.rect;
    const left =
      group.spec.alignLeft || rect.getAttribute("data-align") === "left";
    setAttr(
      text,
      "x",
      String(
        atSeparator
          ? decimal
          : left
            ? num(rect, "x")
            : num(rect, "x") + num(rect, "width") / 2 + shift,
      ),
    );
    setAttr(text, "text-anchor", left || atSeparator ? "start" : "middle");
    setAttr(
      text,
      "y",
      String(y + row.height / 2 + (group.spec.offset ?? DEFAULT_OFFSET)),
    );
    // A button is pressed by a double click (view.ts), it has no more-info.
    if (spec.press) {
      removeAttr(text, "data-entity");
      if (state === "action") {
        setAttr(text, "data-press", entity.entity_id);
        setAttr(text, "data-action", value);
      } else {
        removeAttr(text, "data-press");
      }
    } else {
      setAttr(text, "data-entity", entity.entity_id);
    }
    setAttr(text, "cursor", "pointer");
    setAttr(text, "data-state", state);
    // Layouts that style the states themselves only get the state.
    const plain = state === "normal" || state === "action";
    if (state === "normal" || !this.style.ownStates) {
      setAttr(
        text,
        "fill",
        plain
          ? (this.style.text ?? "currentColor")
          : state === "error"
            ? "red"
            : "orange",
      );
    } else {
      removeAttr(text, "fill");
    }
    if (group.spec.info) this.ellipsis(group, row, text);
  }

  /**
   * Two values of the info box in one row: "Label: first / second", each value
   * with its own more-info and colour; a unit both share is shown once.
   */
  private updatePair(
    group: Group,
    row: Row,
    text: SVGTextElement,
    y: number,
    hass: HomeAssistant,
    first: { value: string; entity: HassEntity },
    second: { value: string; entity: HassEntity; label: string },
  ): void {
    const parts = [first, second].map(({ value, entity }) => {
      const formatted = formatValue(
        hass,
        entity,
        VALUES[value] ?? { digits: 1 },
      );
      return {
        entity,
        text: formatted.text,
        state: this.valueState(value, entity, formatted.state),
      };
    });
    const [a, b] = parts as [(typeof parts)[0], (typeof parts)[0]];
    const unit = b.text.match(/ \S+$/)?.[0];
    if (unit && a.text.endsWith(unit) && a.state === "normal")
      a.text = a.text.slice(0, -unit.length);
    const label = localize(this.language, `info.${second.label}`);
    const key = JSON.stringify([label, ...parts.map((p) => [p.text, p.state])]);
    if (written.get(text) !== key) {
      written.set(text, key);
      text.textContent = "";
      text.append(`${label} `);
      parts.forEach((part, index) => {
        if (index > 0) text.append(" / ");
        const span = create("tspan", {
          "data-entity": part.entity.entity_id,
          "data-state": part.state,
        });
        span.textContent = part.text;
        if (part.state !== "normal" || !this.style.ownStates)
          span.setAttribute("fill", this.stateFill(part.state));
        text.appendChild(span);
      });
    }
    removeAttr(text, "data-entity");
    removeAttr(text, "data-press");
    setAttr(text, "cursor", "pointer");
    setAttr(text, "data-state", "normal");
    setAttr(text, "fill", this.style.text ?? "currentColor");
    setAttr(text, "x", String(num(row.rect, "x")));
    setAttr(text, "text-anchor", "start");
    setAttr(
      text,
      "y",
      String(y + row.height / 2 + (group.spec.offset ?? DEFAULT_OFFSET)),
    );
    this.ellipsis(group, row, text);
  }

  /** State of a shown value: an error of the controller or a finding is red. */
  private valueState(value: string, entity: HassEntity, state: string): string {
    if (
      state === "normal" &&
      ((value === ERROR_CODE && entity.state !== NO_ERROR) ||
        (value === SYSTEM_DIAGNOSIS && entity.state !== DIAGNOSIS_OK))
    )
      return "error";
    return state;
  }

  private stateFill(state: string): string {
    return state === "normal" || state === "action"
      ? (this.style.text ?? "currentColor")
      : state === "error"
        ? "red"
        : "orange";
  }

  /**
   * A row of the info box ends at the box: a longer text (an error, a finding)
   * is cut and ends with "…"; the full text is in the more-info. Without text
   * measurement (tests) nothing is cut.
   */
  private ellipsis(group: Group, row: Row, text: SVGTextElement): void {
    if (typeof text.getComputedTextLength !== "function") return;
    const padding = num(row.rect, "x") - group.left;
    const room = num(row.rect, "x") + num(row.rect, "width") - padding;
    const start = num(row.rect, "x");
    const width = (): number => text.getComputedTextLength();
    if (start + width() <= room) return;
    const nodes: (Text | Element)[] = [];
    const collect = (node: Node): void => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) nodes.push(child as Text);
        else collect(child);
      }
    };
    collect(text);
    for (const node of nodes.reverse()) {
      let content = (node.textContent ?? "").replace(/…$/, "");
      while (content.length > 0 && start + width() > room) {
        content = content.slice(0, -1).trimEnd();
        node.textContent = `${content}…`;
      }
      if (start + width() <= room) return;
      node.textContent = "";
    }
  }

  /**
   * Text of a value. With a separator position (`data-sep`) the part before
   * the decimal separator ends there and the rest starts there, so the rows of
   * a box line up.
   */
  private setText(
    text: SVGTextElement,
    content: string,
    separator: number | undefined,
  ): void {
    const index = separator !== undefined ? separatorIndex(content) : -1;
    const key = JSON.stringify([content, index, separator]);
    if (written.get(text) === key) return;
    written.set(text, key);
    text.textContent = "";
    if (index < 0) {
      text.textContent = content;
      return;
    }
    const span = (value: string, attributes: Record<string, string>) => {
      const tspan = create("tspan", attributes);
      tspan.textContent = value;
      text.appendChild(tspan);
    };
    span(content.slice(0, index), {
      x: String(separator),
      "text-anchor": "end",
    });
    span(content.slice(index), {
      x: String(separator),
      "text-anchor": "start",
    });
  }

  // Elements named in data-run-map get data-state on/off/unknown; the CSS of
  // the layout animates or greys them.
  private updateRunMap(stateOf: (id: string) => HassEntity | undefined): void {
    for (const [elementId, rule] of Object.entries(this.runMap)) {
      const element = this.find(elementId);
      if (element) setAttr(element, "data-state", ruleState(rule, stateOf));
    }
  }

  // --k-* (0..1) from the first known value of a rule; the CSS of the layout
  // turns them into colours and speeds.
  private updateTempVars(
    stateOf: (id: string) => HassEntity | undefined,
  ): void {
    for (const [name, rule] of Object.entries(this.tempVars)) {
      const ids = Array.isArray(rule.id) ? rule.id : [rule.id];
      const value = ids
        .map((id) => numericState(stateOf(id)))
        .find((v) => v !== undefined);
      if (value !== undefined && rule.max !== rule.min) {
        const k = Math.min(
          1,
          Math.max(0, (value - rule.min) / (rule.max - rule.min)),
        );
        setStyle(this.svg, name, k.toFixed(3));
      } else {
        removeStyle(this.svg, name);
      }
    }
  }

  // The defrosts of today in the evaporator: snowflake and count, centred
  // together on the evaporator; hidden without a known count and in modes
  // other than heating and automatic.
  private updateDefrostBadge(
    stateOf: (id: string) => HassEntity | undefined,
  ): void {
    const badge = this.find("defrost-badge") as SVGElement | null;
    if (!badge) return;
    const count = numericState(stateOf(DEFROST_COUNT));
    // only while the mode heats (without the mode of the controller: always)
    const mode = stateOf(OPERATING_MODE);
    const heats = mode === undefined || DEFROST_MODES.includes(mode.state);
    show(badge, count !== undefined && heats);
    if (count === undefined) return;
    const content = String(Math.round(count));
    // flake (18 wide), a gap of 5 and the number (about 11.2 per digit)
    const left = num(badge, "data-cx") - (18 + 5 + 11.2 * content.length) / 2;
    const flake = this.find("defrost-badge-flake");
    if (flake)
      setAttr(
        flake,
        "transform",
        `translate(${left} ${num(badge, "data-cy") - 9}) scale(0.75)`,
      );
    const text = this.find("defrost-badge-text");
    if (text) {
      setAttr(text, "x", String(left + 23));
      if (text.textContent !== content) text.textContent = content;
    }
  }

  // Valve flaps turn with the position; the arrows show the open share.
  private updateValves(stateOf: (id: string) => HassEntity | undefined): void {
    const share = (id: string): number =>
      Math.min(1, Math.max(0, (numericState(stateOf(id)) ?? 0) / 100));
    const valves: [string, string, string, string][] = [
      [
        "dhw-flap",
        "dhw-open-arrows",
        "dhw-closed-arrows",
        "dhw_mixer_position",
      ],
      ["bpv-flap", "bpv-open-arrows", "bpv-closed-arrows", "bypass_valve"],
    ];
    for (const [flapId, openId, closedId, value] of valves) {
      const position = share(value);
      const flap = this.find(flapId);
      if (flap) {
        const [px = "0", py = "0"] = (
          flap.getAttribute("data-pivot") ?? "0 0"
        ).split(" ");
        const a0 = num(flap, "data-a0");
        const a1 = num(flap, "data-a1");
        setAttr(
          flap,
          "transform",
          `rotate(${a0 + (a1 - a0) * position} ${px} ${py})`,
        );
      }
      const open = this.find(openId) as SVGElement | null;
      const closed = this.find(closedId) as SVGElement | null;
      if (open) setStyle(open, "opacity", String(position));
      if (closed) setStyle(closed, "opacity", String(1 - position));
    }
  }
}

const ERROR_CODE = "error_code";
const SYSTEM_DIAGNOSIS = "system_diagnosis";

type HassEntity = NonNullable<HomeAssistant["states"][string]>;

/** Shift of a text placed by its middle: half the x-height of Roboto. */
const MIDDLE_DY = "0.264em";

/** Value ID of the defrosts of today, shown in the evaporator. */
const DEFROST_COUNT = "defrost_count_today";
/** Modes of the controller in which the defrosts are shown. */
const OPERATING_MODE = "operating_mode";
const DEFROST_MODES = ["heating", "automatic_1", "automatic_2"];

/** Value IDs of the COP and of the EER, shown in the row of the COP while cooling. */
const COP = "cop";
const EER = "eer";

/**
 * The entity a value ID shows. Values with a smoothed and an instant entity
 * show the smoothed one, the instant one ("instant") or the instant one with
 * the smoothed one as `<value>_second` ("both"); the COP is the EER while
 * cooling.
 */
export function shownState(
  id: string,
  entityState: (id: string) => HassEntity | undefined,
  smoothing: string,
  cooling: boolean,
): HassEntity | undefined {
  const second = id.endsWith(SECOND);
  let value = second ? id.slice(0, -SECOND.length) : id;
  if (cooling && value === COP) value = EER;
  if (!SMOOTHED_VALUES.includes(value))
    return second ? undefined : entityState(value);
  const smoothed = entityState(value);
  const instant = entityState(`${value}_raw`);
  if (second) return smoothing === "both" && instant ? smoothed : undefined;
  return smoothing === "smoothed" ? smoothed : (instant ?? smoothed);
}

/**
 * The time until the COP (EER) is known again, e.g. " · 8 min", while the
 * compressor does not run steadily; empty otherwise.
 */
export function waiting(
  value: string,
  entity: HassEntity,
  now = Date.now(),
): string {
  if (value !== COP && value !== EER) return "";
  if (entity.state !== "unknown") return "";
  const at = entity.attributes.valid_at;
  if (typeof at !== "string") return "";
  const minutes = Math.ceil((Date.parse(at) - now) / 60000);
  return Number.isFinite(minutes) && minutes > 0 ? ` · ${minutes} min` : "";
}

/** The instant value with the smoothed one: "4,2 · ~4,0 kW" (a common unit once). */
export function withSmoothed(instant: string, smoothed: string): string {
  const unit = smoothed.match(/ \S+$/)?.[0];
  const head =
    unit && instant.endsWith(unit) ? instant.slice(0, -unit.length) : instant;
  return `${head} · ${SMOOTHED_MARK}${smoothed}`;
}

/**
 * Rows of the info box with both values of a pair become one row, at the
 * place of the value chosen first.
 */
function mergePairs(items: Shown[]): Shown[] {
  const byValue = new Map(items.map((item) => [item.value, item]));
  const merged = new Set<string>();
  const result: Shown[] = [];
  for (const item of items) {
    if (merged.has(item.value)) continue;
    const pair = Object.entries(INFO_PAIRS).find(
      ([first, [second]]) => item.value === first || item.value === second,
    );
    const first = pair && byValue.get(pair[0]);
    const second = pair && byValue.get(pair[1][0]);
    if (pair && first && second) {
      merged.add(first.value).add(second.value);
      result.push({
        ...first,
        partner: {
          value: second.value,
          entity: second.entity,
          label: pair[1][1],
        },
      });
    } else {
      result.push({ ...item, partner: undefined });
    }
  }
  return result;
}
