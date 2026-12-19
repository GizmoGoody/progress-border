// Where the progress can come from: an entity's state or attribute between a
// minimum and a maximum. A card that has its own progress (a printer's) does
// not need it.
import { isEntityId, resolveNumber, type HassEntityLike, type HassLike, type SchemaItem } from "./entities.js";

export interface SourceOptions {
  /** The entity whose state, or attribute, sets the progress. */
  entity?: string;
  attribute?: string;
  /** The values shown as an empty bar and as a full bar; each may be an entity ID. */
  min_value?: number | string;
  max_value?: number | string;
}

/** A Home Assistant object that can also format states, as Home Assistant shows them. */
export interface HassFormatting extends HassLike {
  formatEntityState?(stateObj: HassEntityLike): string;
  formatEntityAttributeValue?(stateObj: HassEntityLike, attribute: string): string;
}

export const SOURCE_DEFAULTS = { min_value: 0, max_value: 100 };
export const SOURCE_KEYS = ["entity", "attribute", "min_value", "max_value"] as const;
/** The source's own text items: name and label. */
export const SOURCE_ITEMS: [string, string][] = [
  ["state", "State"],
  ["attribute", "Attribute"],
];
/** The source's fields that take a value or an entity (see bindEntities). */
export const SOURCE_BINDABLE = ["min_value", "max_value"];

/** The progress (0 to 100) of a value between min and max; undefined when the value is not a number or the range is empty. */
export function computePercent(raw: unknown, min: number, max: number): number | undefined {
  const value = typeof raw === "number" ? raw : parseFloat(String(raw));
  const range = max - min;
  if (!Number.isFinite(value) || range === 0) return undefined;
  return Math.max(0, Math.min(100, ((value - min) / range) * 100));
}

/** The progress of the source's entity (its state, or its attribute) now; undefined while it is not known. */
export function sourcePercent(source: SourceOptions | undefined, hass: HassLike | undefined): number | undefined {
  const stateObj = source?.entity ? hass?.states[source.entity] : undefined;
  if (!stateObj) return undefined;
  const raw = source!.attribute ? stateObj.attributes[source!.attribute] : stateObj.state;
  const min = resolveNumber(source!.min_value, hass, SOURCE_DEFAULTS.min_value);
  const max = resolveNumber(source!.max_value, hass, SOURCE_DEFAULTS.max_value);
  return computePercent(raw, min, max);
}

/** The source's text items, formatted as Home Assistant shows them; empty when there is nothing to show. */
export function sourceText(source: SourceOptions | undefined, hass: HassFormatting | undefined): Record<string, string> {
  const stateObj = source?.entity ? hass?.states[source.entity] : undefined;
  if (!hass || !stateObj) return { state: "", attribute: "" };
  const attribute = source!.attribute;
  return {
    state: hass.formatEntityState?.(stateObj) ?? stateObj.state,
    attribute: attribute ? (hass.formatEntityAttributeValue?.(stateObj, attribute) ?? String(stateObj.attributes[attribute] ?? "")) : "",
  };
}

/** Every entity the source reads. */
export function sourceEntities(source: SourceOptions | undefined): string[] {
  if (!source) return [];
  return [...new Set([source.entity, source.min_value, source.max_value].filter(isEntityId))];
}

/** Throws an error that names the first wrong source option; `name` is the group's key in the card's YAML. */
export function checkSource(given: SourceOptions | undefined, name: string): void {
  if (!given) return;
  if (given.entity !== undefined && !isEntityId(given.entity)) throw new Error(`${name}.entity must be an entity ID, such as sensor.progress`);
  if (given.attribute !== undefined && typeof given.attribute !== "string") throw new Error(`${name}.attribute must be an attribute's name`);
  for (const key of ["min_value", "max_value"] as const) {
    const value = given[key];
    if (value !== undefined && typeof value !== "number" && !isEntityId(value)) {
      throw new Error(`${name}.${key} must be a number or an entity ID`);
    }
  }
}

/** The source's options to keep in the YAML: without the defaults and empty fields. */
export function minimalSource<T extends SourceOptions>(given: T): T {
  const out = { ...given } as Record<string, unknown>;
  for (const key of SOURCE_KEYS) {
    const value = out[key];
    if (value === undefined || value === "" || value === SOURCE_DEFAULTS[key as keyof typeof SOURCE_DEFAULTS]) delete out[key];
  }
  return out as T;
}

const sourceFits = (entity: HassEntityLike | undefined) =>
  !!entity &&
  (Number.isFinite(parseFloat(entity.state)) || Object.values(entity.attributes).some((value) => typeof value === "number"));

const fitting = new WeakMap<object, string[]>();

/** The entities that can set the progress: a number as their state or in an attribute (and the one chosen). */
export function sourceEntitiesFitting(hass: HassLike | undefined, current?: string): string[] {
  if (!hass) return [];
  let list = fitting.get(hass.states);
  if (!list) {
    list = Object.keys(hass.states).filter((id) => sourceFits(hass.states[id]));
    fitting.set(hass.states, list);
  }
  return current && !list.includes(current) ? [...list, current] : list;
}

/** The source's fields; min_value and max_value take a value or an entity once passed through bindEntities. */
export function sourceSchema(hass: HassLike | undefined, current?: SourceOptions): SchemaItem[] {
  return [
    {
      name: "entity",
      label: "Entity",
      helper: "The entity whose state, or the attribute below, sets the progress.",
      selector: { entity: { include_entities: sourceEntitiesFitting(hass, current?.entity) } },
    },
    {
      name: "attribute",
      label: "Attribute",
      helper: "The entity's attribute to use instead of its state. Leave the attribute empty to use the state.",
      selector: { attribute: {} },
      context: { filter_entity: "entity" },
    },
    {
      type: "grid",
      name: "",
      schema: [
        { name: "min_value", label: "Minimum value", helper: "The value shown as an empty bar.", selector: { number: { step: "any", mode: "box" } } },
        { name: "max_value", label: "Maximum value", helper: "The value shown as a full bar.", selector: { number: { step: "any", mode: "box" } } },
      ],
    },
  ];
}
