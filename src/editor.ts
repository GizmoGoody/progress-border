// The bar's fields for a card's editor (ha-form schema items), the form's
// data to and from the options, the options left out of the YAML when they
// do nothing or are the defaults, and Home Assistant's own conditions
// editor for the bar's visibility.
import {
  PROGRESS_DEFAULTS, effectList, effectsOf, isSide, progressOptions, spokeAllowed, thresholdsOf,
  type Effect, type ProgressGiven, type Threshold,
} from "./options.js";

type Item = Record<string, unknown>;
type Given = ProgressGiven;

/** What a card adds to the bar's fields. */
export interface EditorCard {
  /** The card's own defaults (see progressOptions). */
  defaults?: Given;
  /** The card's own values for the bar's color (with include_state, "state"), and what each does. */
  color?: { include_state?: boolean; default_color?: string; extra_options?: Item[]; help: Record<string, string> };
  /** The card's own text items: name and label, offered after Progress. */
  items?: [string, string][];
  /** False when the card sets the bar's effects elsewhere (Border Card: the border's effects). */
  effects?: boolean;
}

/** The bar's fields that take a value or an entity, by their path in the form's data (see bindEntities). */
export const PROGRESS_BINDABLE = [
  "thickness", "starts_at", "ends_at", "start", "end", "color", "track_color",
  "color_1", "color_2", "color_3", "text.color", "rhythm_speed", "travel_speed",
];

const options = (pairs: [string, string][]) => pairs.map(([value, label]) => ({ value, label }));
const select = (pairs: [string, string][]) => ({ select: { mode: "dropdown", options: options(pairs) } });
const box = (min: number, max: number, unit: string) => ({ number: { mode: "box", min, max, step: 1, unit_of_measurement: unit } });

/** Help for a menu: what it is for, then what the option chosen does. */
const choiceHelp = (lead: string, chosen: string | undefined, help: Record<string, string>): string =>
  [lead, chosen !== undefined ? help[chosen] : undefined].filter(Boolean).join(" ");

export const PATH_LABELS: [string, string][] = [
  ["full", "Full border"], ["top", "Top edge"], ["right", "Right edge"], ["bottom", "Bottom edge"], ["left", "Left edge"],
  ["custom", "Custom angles"],
];
const PATH_HELP: Record<string, string> = {
  full: "Full border: around the whole card.",
  top: "Top edge: along the top of the card.",
  right: "Right edge: along the right side of the card.",
  bottom: "Bottom edge: along the bottom of the card.",
  left: "Left edge: along the left side of the card.",
  custom: "Custom angles: around the card between two angles, measured clockwise from the top's middle.",
};
const SIDE_LABELS: [string, string][] = [["top", "Top"], ["right", "Right"], ["bottom", "Bottom"], ["left", "Left"]];

/** Which way the bar grows, by path: [clockwise, counterclockwise]. */
const GROWS: Record<string, [string, string]> = {
  top: ["The bar grows from left to right.", "The bar grows from right to left."],
  bottom: ["The bar grows from right to left.", "The bar grows from left to right."],
  left: ["The bar grows from bottom to top.", "The bar grows from top to bottom."],
  right: ["The bar grows from top to bottom.", "The bar grows from bottom to top."],
  full: ["The bar grows clockwise around the card.", "The bar grows counterclockwise around the card."],
  custom: ["The bar grows clockwise, from the start angle to the end angle.", "The bar grows counterclockwise, from the end angle to the start angle."],
};
const ENDS_HELP: Record<string, string> = {
  straight: "Straight: the bar's ends are cut straight across.",
  round: "Rounded: the bar's ends are rounded.",
  spoke: "Spoke: the bar's ends point at the card's center.",
};
const TRACK_HELP: Record<string, string> = {
  none: "None: only the filled part shows.",
  match: "Match: the unfilled part shows in the bar's color, dimmed.",
  custom: "Custom: the unfilled part shows in the track color below, dimmed.",
};
/** Each kind of effect's menu: its options (None first), and what each does to the thing it is on (the bar, the border). */
const EFFECT_MENUS: Record<string, { label: string; lead: string; options: [string, string, string][] }> = {
  glow: { label: "Glow", lead: "Light around the {}.", options: [
    ["none", "None", "no light spreads from the {}"],
    ["halo", "Halo", "soft light spreads from the {}, inside and out"],
  ] },
  color: { label: "Color", lead: "How the color changes.", options: [
    ["none", "None", "the color stays as set"],
    ["rainbow", "Rainbow", "the color cycles through the rainbow"],
  ] },
  rhythm: { label: "Rhythm", lead: "How the brightness changes over time.", options: [
    ["none", "None", "the brightness stays steady"],
    ["breathe", "Breathe", "the {}, glow included, slowly fades out and back in"],
    ["flicker", "Flicker", "the {}, glow included, stutters now and then, like a neon sign"],
  ] },
  travel: { label: "Travel", lead: "Light that runs along the {}.", options: [
    ["none", "None", "nothing runs along the {}"],
    ["shimmer", "Shimmer", "soft sheens drift both ways along the {}"],
    ["comet", "Comet", "a bright head with a fading tail runs along the {}"],
    ["marquee", "Marquee", "lights along the {} blink in turn, like a theater sign"],
    ["pinwheel", "Pinwheel", "spokes from the card's center sweep around the {}"],
  ] },
};
/** The effect fields' names in the form's data, by kind. */
const EFFECT_FIELDS = { glow: "effect_glow", color: "effect_color", rhythm: "effect_rhythm", travel: "effect_travel" } as const;
const speedBox = { number: { mode: "box", min: 1, step: 1, unit_of_measurement: "%" } };

/**
 * The effect fields, in an Effects group: Glow, Color, Rhythm and Travel,
 * the last two each with its speed. `subject` names what they are on, for
 * their help (the bar, the border); `lead` is the group's first line.
 */
export function effectSchema(given: { effect?: unknown }, subject = "bar", lead?: string): Item {
  const chosen = effectsOf(effectList(given.effect));
  const menu = (kind: keyof typeof EFFECT_MENUS) => {
    const m = EFFECT_MENUS[kind];
    const value = chosen[kind as keyof typeof chosen];
    const option = m.options.find(([v]) => v === value) ?? m.options[0];
    return {
      name: EFFECT_FIELDS[kind as keyof typeof EFFECT_FIELDS],
      label: m.label,
      helper: `${m.lead} ${option[1]}: ${option[2]}.`.replaceAll("{}", subject),
      selector: select(m.options.map(([v, l]) => [v, l] as [string, string])),
    };
  };
  const speed = (name: string, label: string, of: string) => ({ name, label, helper: `How fast ${of} runs; 100% is its normal speed.`, selector: speedBox });
  return {
    type: "expandable", name: "effects", flatten: true, title: "Effects",
    ...(lead ? { helper: lead } : {}),
    schema: [
      { type: "grid", name: "", schema: [menu("glow"), menu("color")] },
      { type: "grid", name: "", schema: [menu("rhythm"), speed("rhythm_speed", "Rhythm speed", "Rhythm")] },
      { type: "grid", name: "", schema: [menu("travel"), speed("travel_speed", "Travel speed", "Travel")] },
    ],
  };
}

/** The effect fields' data: each kind's effect, and the speeds (100 when not set). */
export function effectFormData(given: { effect?: unknown; rhythm_speed?: unknown; travel_speed?: unknown }): Item {
  const chosen = effectsOf(effectList(given.effect));
  return {
    effect_glow: chosen.glow, effect_color: chosen.color, effect_rhythm: chosen.rhythm, effect_travel: chosen.travel,
    rhythm_speed: given.rhythm_speed ?? PROGRESS_DEFAULTS.rhythm_speed,
    travel_speed: given.travel_speed ?? PROGRESS_DEFAULTS.travel_speed,
  };
}

/** The effect fields back as effect (one effect, a list, or left out) on the rest of the data. */
export function effectFromForm<T extends Item>(data: T): Omit<T, "effect_glow" | "effect_color" | "effect_rhythm" | "effect_travel"> & { effect?: Effect | Effect[] } {
  const { effect_glow, effect_color, effect_rhythm, effect_travel, effect: _old, ...rest } = data as Item;
  const list = effectList([effect_glow, effect_color, effect_rhythm, effect_travel]);
  const out: Item = { ...rest };
  if (list.length === 1) out.effect = list[0];
  else if (list.length > 1) out.effect = list;
  return out as never;
}

const STYLE_HELP: Record<string, string> = {
  outlined: "Outlined: a pill outlined in the text's color.",
  filled: "Filled: a pill filled with the text's color.",
  plain: "Plain: the text alone, with a shadow.",
};
const TEXT_COLOR_HELP: Record<string, string> = {
  bar: "Bar color: the text is the bar's color, also as the bar's color changes.",
  color: "The text is always this color.",
};

/**
 * The bar's fields, for the options as they are now. They sit in the
 * card's own form, under the bar's group; the text's fields sit in a Text
 * group inside it.
 */
export function progressSchema(given: Given | undefined, card: EditorCard): Item[] {
  const o = progressOptions(given, card.defaults);
  const side = isSide(o.path);
  const counter = o.direction === "counterclockwise" ? 1 : 0;
  const colorHelp: Record<string, string> = {
    thresholds: "Thresholds: the color of the range the progress is in, set below.",
    color: "The bar is always this color.",
    ...card.color?.help,
  };
  const colorChoice = o.color === undefined ? (card.color?.default_color ?? "color")
    : o.color in colorHelp ? o.color : "color";
  const ends: [string, string][] = [["straight", "Straight"], ["round", "Rounded"]];
  if (spokeAllowed(o.path)) ends.push(["spoke", "Spoke"]);
  const textColor = !o.text.color || o.text.color === "bar" ? "bar" : "color";
  return [
    { name: "enabled", label: "Enabled", helper: "Shows the progress bar along the card's border.", selector: { boolean: {} } },
    { name: "path", label: "Path", helper: choiceHelp("", o.path, PATH_HELP), selector: select(PATH_LABELS) },
    ...(o.path === "full"
      ? [{ name: "start_at", label: "Start at", helper: "The side whose middle the bar starts from.", selector: select(SIDE_LABELS) }]
      : []),
    {
      type: "grid", name: "", schema: [
        { name: "thickness", label: "Thickness", helper: "The bar's width; 0 hides the bar.", selector: box(0, 50, "px") },
        ...(side ? [
          { name: "starts_at", label: "Starts at", helper: "Where the bar starts along the side, in the direction it grows.", selector: box(0, 100, "%") },
          { name: "ends_at", label: "Ends at", helper: "Where the bar ends along the side, in the direction it grows.", selector: box(0, 100, "%") },
        ] : []),
        ...(o.path === "custom" ? [
          { name: "start", label: "Start angle", helper: "Degrees clockwise from the top's middle.", selector: box(0, 359, "°") },
          { name: "end", label: "End angle", helper: "Degrees clockwise from the top's middle.", selector: box(1, 360, "°") },
        ] : []),
      ],
    },
    { name: "direction", label: "Direction", helper: GROWS[o.path]?.[counter] ?? "", selector: select([["clockwise", "Clockwise"], ["counterclockwise", "Counterclockwise"]]) },
    { name: "ends", label: "Ends", helper: choiceHelp("", o.ends, ENDS_HELP), selector: select(ends) },
    {
      name: "color", label: "Color", helper: choiceHelp("", colorChoice, colorHelp),
      selector: {
        ui_color: {
          ...(card.color?.include_state ? { include_state: true } : {}),
          ...(card.color?.default_color ? { default_color: card.color.default_color } : {}),
          extra_options: [{ value: "thresholds", label: "Thresholds", icon: "mdi:gauge" }, ...(card.color?.extra_options ?? [])],
        },
      },
    },
    ...(o.color === "thresholds" ? [
      { type: "grid", name: "", schema: [
        { name: "color_1", label: "Low color", helper: "The color from 0% up to the limit beside it.", selector: { ui_color: {} } },
        { name: "split_1", label: "Up to", helper: "Where the low range ends.", selector: box(0, 100, "%") },
      ] },
      { type: "grid", name: "", schema: [
        { name: "color_2", label: "Middle color", helper: "The color from the low range up to the limit beside it.", selector: { ui_color: {} } },
        { name: "split_2", label: "Up to", helper: "Where the middle range ends.", selector: box(0, 100, "%") },
      ] },
      { name: "color_3", label: "High color", helper: "Above the middle range, up to 100%.", selector: { ui_color: {} } },
    ] : []),
    { name: "track", label: "Track", helper: choiceHelp("The unfilled part of the bar.", o.track, TRACK_HELP), selector: select([["none", "None"], ["match", "Match"], ["custom", "Custom"]]) },
    ...(o.track === "custom" ? [{ name: "track_color", label: "Track color", helper: "The unfilled part's color, dimmed.", selector: { ui_color: {} } }] : []),
    ...(card.effects === false ? [] : [effectSchema(o)]),
    {
      type: "expandable", name: "text", title: "Text",
      schema: [
        { name: "enabled", label: "Show text", helper: "The text sits just inside the card's edge by the bar, at the bar's start until it fits inside the filled part, then just short of the fill's tip.", selector: { boolean: {} } },
        { name: "style", label: "Style", helper: choiceHelp("", o.text.style, STYLE_HELP), selector: select([["outlined", "Outlined"], ["filled", "Filled"], ["plain", "Plain"]]) },
        {
          name: "content", label: "Content",
          helper: "What the text shows, in this order; drag to sort. Along the top or bottom edge the items sit in one row; along the left or right side they stack, lined up against that side.",
          selector: { select: { multiple: true, reorder: true, options: options([["value", "Progress"], ...(card.items ?? [])]) } },
        },
        {
          name: "color", label: "Text color", helper: choiceHelp("", textColor, TEXT_COLOR_HELP),
          selector: { ui_color: { default_color: "bar", extra_options: [{ value: "bar", label: "Bar color", icon: "mdi:palette" }] } },
        },
      ],
    },
  ];
}

/** The options as the bar's fields show them: the defaults filled in, and the three threshold ranges as a color and an upper limit each. */
export function progressFormData(given: Given | undefined, card: EditorCard): Item {
  const { thresholds: _saved, visibility: _shown, ...o } = progressOptions(given, card.defaults);
  const ranges = thresholdsOf({ thresholds: given?.thresholds ?? PROGRESS_DEFAULTS.thresholds });
  const { effect: _effect, rhythm_speed: _r, travel_speed: _t, ...bar } = o;
  return {
    ...bar,
    ...(card.effects === false ? {} : effectFormData(given ?? {})),
    text: { ...o.text },
    color_1: ranges[0]?.color, split_1: ranges[0]?.below,
    color_2: ranges[1]?.color, split_2: ranges[1]?.below,
    color_3: ranges[2]?.color,
  };
}

/** The options from the bar's fields: the ranges back as thresholds (an emptied field keeps the default's). */
export function progressFromForm(data: Item, given?: Given): Given {
  const { color_1, split_1, color_2, split_2, color_3, ...rest } = data as Record<string, any>;
  const [low, middle, high] = PROGRESS_DEFAULTS.thresholds;
  const thresholds: Threshold[] = [
    { below: split_1 ?? low.below, color: color_1 || low.color },
    { below: split_2 ?? middle.below, color: color_2 || middle.color },
    { color: color_3 || high.color },
  ];
  const out = "effect_glow" in rest ? effectFromForm(rest) : rest;
  return { ...out, thresholds, ...(given?.visibility !== undefined ? { visibility: given.visibility } : {}) } as Given;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The options to keep in the YAML: without the ones that do nothing with the
 * choices made (the angles but for custom angles, the start but for the full
 * border, the thresholds but for color: thresholds, ...) and without those
 * equal to the card's defaults. Undefined when nothing is left. Visibility is
 * kept as given, also empty.
 */
export function minimalProgress(given: Given | undefined, defaults: Given = {}): Given | undefined {
  if (!given || typeof given !== "object") return undefined;
  const full = progressOptions(given, defaults);
  const base = progressOptions({}, defaults);
  const out: Record<string, unknown> = { ...given };
  if (full.path !== "custom") { delete out.start; delete out.end; }
  if (full.path !== "full") delete out.start_at;
  if (!isSide(full.path)) { delete out.starts_at; delete out.ends_at; }
  if (full.ends === "straight" && given.ends === "spoke") delete out.ends;
  if (full.track !== "custom") delete out.track_color;
  if (full.color !== "thresholds") delete out.thresholds;
  for (const [key, value] of Object.entries(out)) {
    if (key === "text" || key === "visibility") continue;
    const compared = key === "effect" ? effectList(value) : value;
    if (value === undefined || value === "" || same(compared, (base as unknown as Record<string, unknown>)[key])) delete out[key];
  }
  if (out.color === undefined) delete out.color;
  if (given.text && typeof given.text === "object") {
    const text = Object.fromEntries(Object.entries(given.text).filter(([key, value]) =>
      value !== undefined && value !== "" && !same(value, (base.text as unknown as Record<string, unknown>)[key])));
    if (Object.keys(text).length) out.text = text;
    else delete out.text;
  }
  // An empty visibility is kept: the bar always shows, instead of the card's default conditions
  return Object.keys(out).length ? (out as Given) : undefined;
}

/**
 * Loads Home Assistant's conditions editor (ha-card-conditions-editor) the
 * way Home Assistant does: with the conditional card's editor, which uses it.
 */
export async function loadConditionsEditor(): Promise<void> {
  if (customElements.get("ha-card-conditions-editor")) return;
  const helpers = await window.loadCardHelpers?.();
  helpers?.createCardElement({ type: "conditional", conditions: [], card: { type: "vertical-stack", cards: [] } });
  await customElements.whenDefined("hui-conditional-card");
  const card = customElements.get("hui-conditional-card") as unknown as { getConfigElement?: () => Promise<unknown> } | undefined;
  await card?.getConfigElement?.();
}
