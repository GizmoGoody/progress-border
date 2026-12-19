// The progress bar's options, as both cards write them in YAML: their
// types, their defaults, the check that names a wrong value, and the
// colors and text worked out from them.

export type Side = "top" | "right" | "bottom" | "left";
/** Where the bar runs: around the whole border, along one side, or between two angles. */
export type Path = "full" | Side | "custom";
export type Direction = "clockwise" | "counterclockwise";
/** How the bar's ends look: cut straight across, rounded, or pointing at the card's center. */
export type Ends = "straight" | "round" | "spoke";
/** The unfilled part: none, the bar's color dimmed, or another color dimmed. */
export type Track = "none" | "match" | "custom";
/** Light around the bar. */
export type Glow = "halo";
/** How the bar's color changes. */
export type ColorEffect = "rainbow";
/** How the bar's brightness changes over time. */
export type Rhythm = "breathe" | "flicker";
/** Light that runs along the bar. */
export type Travel = "shimmer" | "comet" | "marquee" | "pinwheel";
export type Effect = Glow | ColorEffect | Rhythm | Travel;
/** The effects chosen, one (or none) of each kind. */
export interface Effects {
  glow: Glow | "none";
  color: ColorEffect | "none";
  rhythm: Rhythm | "none";
  travel: Travel | "none";
}
/** How the text on the bar looks: a pill outlined in its color, a pill filled with it, or the text alone. */
export type TextStyle = "outlined" | "filled" | "plain";

/** A range of the progress (up to below, in %) and its color; the last range has no below. */
export interface Threshold {
  below?: number;
  color: string;
}

export interface ProgressText {
  enabled: boolean;
  style: TextStyle;
  /** The items the text shows, in order: value (the progress in %) and the card's own. */
  content: string[];
  /** A color, or "bar" for the bar's color. */
  color: string;
}

export interface ProgressOptions {
  enabled: boolean;
  path: Path;
  /** Where a full-border path starts. */
  start_at: Side;
  /** A custom path's angles, in degrees clockwise from the top. */
  start: number;
  end: number;
  /** Where the bar starts and ends along one side, in % of the side, in the direction it grows. */
  starts_at: number;
  ends_at: number;
  thickness: number;
  direction: Direction;
  ends: Ends;
  track: Track;
  track_color?: string;
  /** The effects, at most one of each kind (see EFFECT_KINDS). */
  effect: Effect[];
  /** How fast the rhythm and the travel run, in % of their normal speed. */
  rhythm_speed: number;
  travel_speed: number;
  /** A color, or "thresholds" for the color of the range the progress is in. A card can offer more values. */
  color?: string;
  /** The ranges for color: thresholds, lowest first. */
  thresholds: Threshold[];
  text: ProgressText;
  /** Home Assistant's visibility conditions: the bar shows only while they are met. */
  visibility?: unknown[];
}

export const SIDES: Side[] = ["top", "right", "bottom", "left"];
export const PATHS: Path[] = ["full", ...SIDES, "custom"];
export const DIRECTIONS: Direction[] = ["clockwise", "counterclockwise"];
export const ENDS: Ends[] = ["straight", "round", "spoke"];
export const TRACKS: Track[] = ["none", "match", "custom"];
/** The effects of each kind; one of each can be combined. */
export const EFFECT_KINDS: { [K in keyof Effects]: Exclude<Effects[K], "none">[] } = {
  glow: ["halo"],
  color: ["rainbow"],
  rhythm: ["breathe", "flicker"],
  travel: ["shimmer", "comet", "marquee", "pinwheel"],
};
export const EFFECTS: Effect[] = Object.values(EFFECT_KINDS).flat();
/** Effects of earlier versions, and what replaces each. */
const REPLACED_EFFECTS: Record<string, string> = {
  glow: "glow is renamed halo",
  pulse: "pulse is removed: use halo with breathe",
  chase: "chase is renamed pinwheel",
};
export const TEXT_STYLES: TextStyle[] = ["outlined", "filled", "plain"];

export const PROGRESS_DEFAULTS: ProgressOptions = {
  enabled: false,
  path: "full",
  start_at: "top",
  start: 0,
  end: 360,
  starts_at: 0,
  ends_at: 100,
  thickness: 4,
  direction: "clockwise",
  ends: "straight",
  track: "none",
  effect: [],
  rhythm_speed: 100,
  travel_speed: 100,
  thresholds: [
    { below: 20, color: "error" },
    { below: 60, color: "warning" },
    { color: "success" },
  ],
  text: { enabled: false, style: "outlined", content: ["value"], color: "bar" },
};

/** Spoke ends point at the card's center, so they are offered only around the border. */
export const spokeAllowed = (path: Path): boolean => path === "full" || path === "custom";

export const isSide = (path: string): path is Side => (SIDES as string[]).includes(path);

/** The effects as a list: one effect, a list of them, or none (none, or left out). */
export function effectList(value: unknown): Effect[] {
  const list = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
  return [...new Set(list.filter((item): item is Effect => (EFFECTS as unknown[]).includes(item)))];
}

/** The effects by kind; none for a kind not chosen. */
export function effectsOf(list: Effect[]): Effects {
  const pick = <K extends keyof Effects>(kind: K) =>
    (list.find((effect) => (EFFECT_KINDS[kind] as Effect[]).includes(effect)) ?? "none") as Effects[K];
  return { glow: pick("glow"), color: pick("color"), rhythm: pick("rhythm"), travel: pick("travel") };
}

/** The options as a card's YAML gives them: effect may be one effect or a list, and none. */
export type ProgressGiven = Partial<Omit<ProgressOptions, "text" | "effect">> & {
  text?: Partial<ProgressText>;
  effect?: Effect | Effect[] | "none";
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The options with the defaults filled in. A card passes its own defaults
 * where it differs from these; the given options win over both.
 */
export function progressOptions(given?: ProgressGiven, defaults: ProgressGiven = {}): ProgressOptions {
  const { text: givenText, ...rest } = given ?? {};
  const { text: cardText, ...cardRest } = defaults;
  const merged = { ...PROGRESS_DEFAULTS, ...cardRest, ...rest } as unknown as ProgressOptions;
  merged.effect = effectList(merged.effect);
  merged.text = { ...PROGRESS_DEFAULTS.text, ...cardText, ...givenText };
  if (merged.ends === "spoke" && !spokeAllowed(merged.path)) merged.ends = "straight";
  return merged;
}

const one = (key: string, value: unknown, allowed: readonly string[]) => {
  if (value !== undefined && !allowed.includes(value as string)) {
    throw new Error(`Unknown ${key}: ${String(value)}. Use one of: ${allowed.join(", ")}`);
  }
};

const number = (key: string, value: unknown, min: number, max: number, entities = false) => {
  if (value === undefined || (entities && typeof value === "string" && value.includes("."))) return;
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${key} must be a number from ${min} to ${max}`);
  }
};

const speed = (key: string, value: unknown, entities: boolean) => {
  if (value === undefined || (entities && typeof value === "string" && value.includes("."))) return;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${key} must be a number above 0, in % of the normal speed`);
  }
};

/** Throws an error for an unknown or replaced effect, and for two effects of one kind. */
export function checkEffects(key: string, value: unknown): void {
  if (value === undefined || value === "none") return;
  const list = Array.isArray(value) ? value : [value];
  for (const item of list) {
    if (typeof item === "string" && REPLACED_EFFECTS[item]) throw new Error(`${key}: ${REPLACED_EFFECTS[item]}`);
    if (!(EFFECTS as unknown[]).includes(item)) throw new Error(`Unknown ${key}: ${String(item)}. Use any of: ${EFFECTS.join(", ")}`);
  }
  for (const effects of Object.values(EFFECT_KINDS) as string[][]) {
    const both = list.filter((item) => effects.includes(item));
    if (both.length > 1) throw new Error(`${key} has ${both.join(" and ")}; use only one of them`);
  }
}

/**
 * Throws an error that names the first wrong option. `name` is the group's
 * key in the card's YAML; `colors` are the card's own values for color.
 * With `entities`, a number may also be an entity ID, which the card reads.
 */
export function checkProgress(given: unknown, name: string, colors: string[] = [], entities = false, items: string[] = []): void {
  if (given === undefined) return;
  if (!isObject(given)) throw new Error(`${name} must be a set of options, such as path: top`);
  const p = given as Record<string, unknown>;
  if (p.enabled !== undefined && typeof p.enabled !== "boolean") throw new Error(`${name}.enabled must be true or false`);
  one(`${name}.path`, p.path, PATHS);
  one(`${name}.start_at`, p.start_at, SIDES);
  one(`${name}.direction`, p.direction, DIRECTIONS);
  one(`${name}.ends`, p.ends, ENDS);
  one(`${name}.track`, p.track, TRACKS);
  checkEffects(`${name}.effect`, p.effect);
  speed(`${name}.rhythm_speed`, p.rhythm_speed, entities);
  speed(`${name}.travel_speed`, p.travel_speed, entities);
  number(`${name}.start`, p.start, 0, 359, entities);
  number(`${name}.end`, p.end, 1, 360, entities);
  number(`${name}.starts_at`, p.starts_at, 0, 100, entities);
  number(`${name}.ends_at`, p.ends_at, 0, 100, entities);
  number(`${name}.thickness`, p.thickness, 0, 50, entities);
  if (p.color !== undefined && (typeof p.color !== "string" || !p.color)) {
    throw new Error(`${name}.color must be a color, thresholds${colors.length ? `, ${colors.join(", ")}` : ""}`);
  }
  if (p.thresholds !== undefined) {
    if (!Array.isArray(p.thresholds) || !p.thresholds.every((r) => isObject(r) && typeof r.color === "string")) {
      throw new Error(`${name}.thresholds must be a list of ranges, each with a color and, but for the last, below`);
    }
  }
  if (p.visibility !== undefined && !Array.isArray(p.visibility)) {
    throw new Error(`${name}.visibility must be a list of conditions, as in a card's visibility`);
  }
  if (p.text !== undefined) {
    if (!isObject(p.text)) throw new Error(`${name}.text must be a set of options, such as enabled: true`);
    const t = p.text;
    if (t.enabled !== undefined && typeof t.enabled !== "boolean") throw new Error(`${name}.text.enabled must be true or false`);
    one(`${name}.text.style`, t.style, TEXT_STYLES);
    const known = ["value", ...items];
    if (t.content !== undefined && (!Array.isArray(t.content) || !t.content.every((item) => known.includes(item as string)))) {
      throw new Error(`${name}.text.content must be a list of ${known.join(", ")}`);
    }
    if (t.color !== undefined && typeof t.color !== "string") throw new Error(`${name}.text.color must be a color, or bar`);
  }
}

/** The thresholds, lowest first, with the last one (no below) at the end; the defaults when none are given. */
export function thresholdsOf(options: Pick<ProgressOptions, "thresholds">): Threshold[] {
  const given = Array.isArray(options.thresholds) ? options.thresholds.filter((r) => isObject(r) && r.color) : [];
  const ranges = given.length ? given : PROGRESS_DEFAULTS.thresholds;
  const bounded = ranges.filter((r) => Number.isFinite(r.below)).sort((a, b) => a.below! - b.below!);
  const last = ranges.find((r) => !Number.isFinite(r.below));
  return last ? [...bounded, last] : bounded;
}

/** The color of the range a progress (0 to 100) falls in, or undefined when no range holds it. */
export function thresholdColor(thresholds: Threshold[], percent: number): string | undefined {
  for (const range of thresholds) {
    if (!Number.isFinite(range.below) || percent < range.below!) return range.color;
  }
  return undefined;
}

/** Theme color names, as Home Assistant's color picker gives them (its THEME_COLORS). */
const THEME_COLORS = new Set([
  "primary", "accent", "disabled", "red", "pink", "purple", "deep-purple", "indigo", "blue", "light-blue", "cyan",
  "teal", "green", "light-green", "lime", "yellow", "amber", "orange", "deep-orange", "brown", "light-grey", "grey",
  "dark-grey", "blue-grey", "black", "white",
]);
/** Home Assistant's state colors, each with the theme color it falls back to where a theme has no state color. */
const STATE_FALLBACKS: Record<string, string> = { error: "red", warning: "amber", success: "green", info: "blue" };
const RGB_TRIPLET = /^[[(]?\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*[\])]?$/;

/**
 * A color as CSS: a theme color as its theme variable (Home Assistant's
 * computeCssColor rule), "r, g, b" as rgb(), and any other CSS color as it
 * is. Undefined for anything that is not a color.
 */
export function toCssColor(value: string | undefined): string | undefined {
  const color = value?.trim();
  if (!color) return undefined;
  if (THEME_COLORS.has(color)) return `var(--${color}-color)`;
  if (STATE_FALLBACKS[color]) return `var(--${color}-color, var(--${STATE_FALLBACKS[color]}-color))`;
  const rgb = RGB_TRIPLET.exec(color);
  if (rgb) return `rgb(${rgb[1]}, ${rgb[2]}, ${rgb[3]})`;
  return typeof CSS !== "undefined" && CSS.supports("color", color) ? color : undefined;
}

/**
 * The bar's color as CSS: the range's color with thresholds (when the
 * progress is known), the color given, or the card's own color otherwise
 * (`own`: the border's color, the printer state's color).
 */
export function barColor(options: Pick<ProgressOptions, "color" | "thresholds">, percent: number | undefined, own: string): string {
  if (options.color === "thresholds") {
    const range = percent === undefined ? undefined : thresholdColor(thresholdsOf(options), percent);
    return toCssColor(range) ?? own;
  }
  return toCssColor(options.color) ?? own;
}

/** The text's color as CSS: the bar's color unless another is given. */
export function textColor(options: Pick<ProgressOptions, "text">, bar: string): string {
  const color = options.text.color;
  return !color || color === "bar" ? bar : (toCssColor(color) ?? bar);
}

/** The text's items, in the order of content: value as the progress in %, the others from the card's values; empty ones left out. */
export function textItems(content: string[], percent: number | undefined, values: Record<string, string | undefined> = {}): string[] {
  return content
    .map((item) => (item === "value" ? (percent === undefined ? "" : `${Math.round(percent)}%`) : values[item] ?? ""))
    .filter((text) => text.trim() !== "");
}
