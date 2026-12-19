// Options that may be an entity ID instead of a value: reading them, the
// entities that can set each kind, and the editor's field for them, Home
// Assistant's choose selector with a Value and an Entity choice.
import { toCssColor, type ProgressGiven } from "./options.js";

export interface HassEntityLike {
  state: string;
  attributes: Record<string, unknown>;
}

export interface HassLike {
  states: Record<string, HassEntityLike>;
}

/** What an option holds: a number, or a color. */
export type ValueKind = "number" | "color";

type Item = Record<string, unknown>;

const ENTITY_ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;

/** The bar's options that are numbers, and those that are colors; each may be an entity ID. */
export const NUMBER_OPTIONS = ["start", "end", "starts_at", "ends_at", "thickness", "rhythm_speed", "travel_speed"] as const;
export const COLOR_OPTIONS = ["color", "track_color"] as const;

export function isEntityId(value: unknown): value is string {
  return typeof value === "string" && ENTITY_ID.test(value);
}

/** A value as text, read from the entity's state when the value is an entity ID. */
export function valueText(value: unknown, hass: HassLike | undefined): string | undefined {
  if (isEntityId(value)) return hass?.states[value]?.state;
  return value === undefined || value === null ? undefined : String(value);
}

/** A number, read from the entity's state when the value is an entity ID; the fallback when it is not a number. */
export function resolveNumber(value: unknown, hass: HassLike | undefined, fallback: number): number {
  if (typeof value === "number") return value;
  const number = parseFloat(valueText(value, hass) ?? "");
  return Number.isFinite(number) ? number : fallback;
}

/** A color as CSS, read from the entity's state when the value is an entity ID; undefined when it is not a color. */
export function resolveColor(value: unknown, hass?: HassLike): string | undefined {
  return toCssColor(valueText(value, hass));
}

/**
 * The bar's options with every entity ID read: numbers as numbers (left out
 * when the state is not a number, so the default applies), and colors as the
 * entity's state.
 */
export function readEntities<T extends ProgressGiven>(given: T | undefined, hass: HassLike | undefined): T {
  const out: Record<string, unknown> = { ...given };
  for (const key of NUMBER_OPTIONS) {
    if (!isEntityId(out[key])) continue;
    const number = parseFloat(valueText(out[key], hass) ?? "");
    if (Number.isFinite(number)) out[key] = number;
    else delete out[key];
  }
  for (const key of COLOR_OPTIONS) {
    if (isEntityId(out[key])) out[key] = valueText(out[key], hass);
  }
  if (given?.text && isEntityId(given.text.color)) {
    out.text = { ...given.text, color: valueText(given.text.color, hass) };
  }
  if (Array.isArray(given?.thresholds)) {
    out.thresholds = given!.thresholds.map((range) =>
      isEntityId(range?.color) ? { ...range, color: valueText(range.color, hass) ?? "" } : range,
    );
  }
  return out as T;
}

/** Every entity ID in the bar's options, so a card updates when one of them changes. */
export function barEntities(given: ProgressGiven | undefined): string[] {
  if (!given) return [];
  const values: unknown[] = [
    ...NUMBER_OPTIONS.map((key) => given[key]),
    ...COLOR_OPTIONS.map((key) => given[key]),
    given.text?.color,
    ...(Array.isArray(given.thresholds) ? given.thresholds.map((range) => range?.color) : []),
  ];
  return [...new Set(values.filter(isEntityId))];
}

const isNumeric = (value: unknown) => Number.isFinite(parseFloat(String(value)));

/** Whether an entity can set an option of this kind now: its state is a number, or a color. */
export function entityFits(kind: ValueKind, entity: HassEntityLike | undefined): boolean {
  if (!entity) return false;
  return kind === "number" ? isNumeric(entity.state) : toCssColor(entity.state) !== undefined;
}

const fitting = new WeakMap<object, Partial<Record<ValueKind, string[]>>>();

/** The entities that can set an option of this kind now, worked out once for each set of states. */
export function fittingEntities(kind: ValueKind, hass: HassLike | undefined): string[] {
  if (!hass) return [];
  const known = fitting.get(hass.states) ?? {};
  if (!known[kind]) {
    known[kind] = Object.keys(hass.states).filter((id) => entityFits(kind, hass.states[id]));
    fitting.set(hass.states, known);
  }
  return known[kind]!;
}

/** The two choices of a value-or-entity field, as its toggle shows them. */
export const VALUE_CHOICE = "Value";
export const ENTITY_CHOICE = "Entity";

/**
 * Home Assistant's choose selector for an option that takes a value or an
 * entity: the value's own selector, or an entity picker that lists only the
 * entities whose state fits (and the one chosen, whatever its state now).
 */
export function entityChoice(valueSelector: Item, kind: ValueKind, hass: HassLike | undefined, current?: unknown): Item {
  const entities = fittingEntities(kind, hass);
  const include = isEntityId(current) && !entities.includes(current) ? [...entities, current] : entities;
  return {
    choose: {
      choices: {
        [VALUE_CHOICE]: { selector: valueSelector },
        [ENTITY_CHOICE]: { selector: { entity: { include_entities: include } } },
      },
    },
  };
}

export interface SchemaItem {
  name: string;
  type?: string;
  title?: string;
  label?: string;
  helper?: string;
  flatten?: boolean;
  selector?: Item;
  context?: Record<string, string>;
  schema?: SchemaItem[];
  [key: string]: unknown;
}

const kindOf = (selector: Item | undefined): ValueKind => (selector && "number" in selector ? "number" : "color");

/** The object that holds the last key of a path. */
function parentOf(data: Item, path: string[]): Item | undefined {
  let node: unknown = data;
  for (const key of path.slice(0, -1)) node = (node as Item | undefined)?.[key];
  return typeof node === "object" && node !== null ? (node as Item) : undefined;
}

const valueAt = (data: Item, path: string): unknown => {
  const keys = path.split(".");
  return parentOf(data, keys)?.[keys[keys.length - 1]];
};

/**
 * The fields with each field that takes an entity (its path in `paths`) as a
 * value-or-entity field. `data` is the form's data (see toChoose), for the
 * entity chosen in each.
 */
export function bindEntities(schema: SchemaItem[], paths: string[], hass: HassLike | undefined, data: Item, prefix = ""): SchemaItem[] {
  return schema.map((item) => {
    if (item.type === "expandable" || item.type === "grid") {
      const inner = item.type === "expandable" && item.name && !item.flatten ? `${prefix}${item.name}.` : prefix;
      return { ...item, schema: bindEntities(item.schema ?? [], paths, hass, data, inner) };
    }
    const path = `${prefix}${item.name}`;
    if (!paths.includes(path) || !item.selector) return item;
    const chosen = (valueAt(data, path) as Item | undefined)?.[ENTITY_CHOICE];
    return { ...item, selector: entityChoice(item.selector, kindOf(item.selector), hass, chosen) };
  });
}

/** The choice each value-or-entity field shows, by path: kept by the editor, so a field set to Entity stays so until an entity is picked. */
export type Choices = Record<string, string>;

/** The form's data with each value or entity ID as the choose selector's value, the choice shown first. */
export function toChoose(data: Item, paths: string[], choices: Choices = {}): Item {
  for (const path of paths) {
    const keys = path.split(".");
    const parent = parentOf(data, keys);
    if (!parent) continue;
    const key = keys[keys.length - 1];
    const value = parent[key];
    const entity = isEntityId(value);
    parent[key] = {
      active_choice: entity ? ENTITY_CHOICE : (choices[path] ?? VALUE_CHOICE),
      ...(entity ? { [ENTITY_CHOICE]: value } : value !== undefined ? { [VALUE_CHOICE]: value } : {}),
    };
  }
  return data;
}

/** The inverse of toChoose: each field's value, or its entity when Entity is chosen. It records each field's choice in `choices`. */
export function fromChoose(data: Item, paths: string[], choices: Choices = {}): Item {
  for (const path of paths) {
    const keys = path.split(".");
    const parent = parentOf(data, keys);
    if (!parent) continue;
    const key = keys[keys.length - 1];
    const field = parent[key];
    if (typeof field !== "object" || field === null || !("active_choice" in field)) continue;
    const { active_choice, [VALUE_CHOICE]: value, [ENTITY_CHOICE]: entity } = field as Item;
    choices[path] = active_choice as string;
    const picked = active_choice === ENTITY_CHOICE ? entity : value;
    if (picked === undefined || picked === "" || picked === null) delete parent[key];
    else parent[key] = picked;
  }
  return data;
}
