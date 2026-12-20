// The bar on a card: a Lit controller that measures the card, draws the
// bar and its text, places the text, and follows the bar's visibility
// conditions with Home Assistant's own conditional card.
import { html, nothing, svg, type ReactiveController, type ReactiveControllerHost, type TemplateResult } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { barOf, spokeCircle, textPlace, textSide, type Bar, type Box } from "./geometry.js";
import { effectsOf, isSide, textColor, textItems, toCssColor, type Effects, type ProgressOptions } from "./options.js";

/** How far the text sits inside the card's edge, and from the bar's start or tip (px). */
export const TEXT_OFFSET = 4;
/** The strength of a track's color, so the fill always stands out. */
export const TRACK_STRENGTH = "30%";

/** The travel's normal speed: how far it runs in a second (px). */
const TRAVEL_PACE = 1000 / 2.6;
const NO_EFFECTS: Effects = { glow: "none", color: "none", rhythm: "none", travel: "none" };
let controllers = 0;

export interface ProgressDraw {
  /** The options, with the defaults filled in (see progressOptions). */
  options: ProgressOptions;
  /** The progress (0 to 100), or undefined while it is not known: the bar then pulses along its whole range. */
  percent?: number;
  /** The bar's color as CSS (see barColor). */
  color: string;
  /** The card's own text items, by name (see textItems); value, the progress, is the bar's own. */
  text?: Record<string, string | undefined>;
}

interface HomeAssistantLike {
  states: Record<string, unknown>;
}

type ConditionalCard = HTMLElement & { hass?: unknown; preview?: boolean; setConfig(config: unknown): void };

interface CardHelpers {
  createCardElement(config: Record<string, unknown>): HTMLElement;
}

declare global {
  interface Window {
    loadCardHelpers?: () => Promise<CardHelpers>;
  }
}

let helpers: CardHelpers | undefined;
const helpersReady = typeof window !== "undefined" ? window.loadCardHelpers?.().then((h) => (helpers = h)) : undefined;

/** The track's color: the bar's color or the track color, dimmed; none without a track. */
export function trackColor(options: ProgressOptions, bar: string): string | undefined {
  if (options.track === "match") return `color-mix(in srgb, ${bar} ${TRACK_STRENGTH}, transparent)`;
  if (options.track === "custom") {
    return `color-mix(in srgb, ${toCssColor(options.track_color) ?? bar} ${TRACK_STRENGTH}, transparent)`;
  }
  return undefined;
}

/**
 * The bar on a card. The host renders `render()` inside the element the bar
 * covers (`box()`: positioned, with the card's corner radius), and adds
 * `progressStyles` to its styles. The controller measures that element,
 * places the text after each update, and asks the host to update when the
 * card's size or the visibility conditions' result changes.
 */
export class ProgressBorder implements ReactiveController {
  private _box?: Box;
  private _observer?: ResizeObserver;
  private _observed?: Element;
  private _bar?: Bar;
  private _conditions?: string;
  private _probe?: ConditionalCard;
  private _visible = true;
  private _waiting = false;
  /** Makes the ids of the bar's masks unique, also with two bars in one card. */
  private readonly _id = `pb${++controllers}`;

  constructor(
    private readonly host: ReactiveControllerHost & HTMLElement,
    private readonly box: () => HTMLElement | null | undefined,
  ) {
    host.addController(this);
  }

  hostConnected(): void {
    this._observed = undefined;
  }

  hostDisconnected(): void {
    this._observer?.disconnect();
    this._observed = undefined;
  }

  hostUpdated(): void {
    const el = this.box();
    if (el && el !== this._observed) {
      this._observer ??= new ResizeObserver(() => this._measure());
      if (this._observed) this._observer.unobserve(this._observed);
      this._observer.observe(el);
      this._observed = el;
      this._measure();
    }
    this._placeText();
  }

  /** Whether the visibility conditions are met (always, without conditions). */
  get visible(): boolean {
    return this._visible;
  }

  /**
   * Follow these visibility conditions, as a card's visibility does. Home
   * Assistant's conditional card checks them (also the ones only Home
   * Assistant's server can check), so they work as they do on any card.
   */
  watch(conditions: unknown[] | undefined, hass: HomeAssistantLike | undefined, editing = false): void {
    // While the card is edited (its preview), the bar shows whatever its conditions say, as Home Assistant shows a hidden card
    const key = !editing && conditions?.length ? JSON.stringify(conditions) : undefined;
    if (!key) {
      this._conditions = undefined;
      this._probe = undefined;
      this._setVisible(true);
      return;
    }
    if (key !== this._conditions || !this._probe) {
      this._conditions = key;
      this._probe = this._makeProbe(conditions!);
    }
    const probe = this._probe;
    if (probe && hass && probe.hass !== hass) {
      probe.hass = hass;
      // The first result: the conditional card sets hidden only when it changes
      (probe as { updateComplete?: Promise<unknown> }).updateComplete?.then(() => {
        if (probe === this._probe) this._setVisible(!probe.hasAttribute("hidden"));
      });
    }
  }

  private _makeProbe(conditions: unknown[]): ConditionalCard | undefined {
    if (!helpers) {
      if (!this._waiting) {
        this._waiting = true;
        helpersReady?.then(() => {
          this._waiting = false;
          this._probe = undefined;
          this.host.requestUpdate();
        });
      }
      return undefined;
    }
    const probe = helpers.createCardElement({
      type: "conditional",
      conditions,
      card: { type: "vertical-stack", cards: [] },
    }) as ConditionalCard;
    probe.preview = false;
    // The conditional card hides itself (its hidden attribute) while the conditions are not met
    new MutationObserver(() => this._setVisible(!probe.hasAttribute("hidden"))).observe(probe, {
      attributes: true,
      attributeFilter: ["hidden"],
    });
    this._setVisible(false);
    return probe;
  }

  private _setVisible(visible: boolean): void {
    if (visible === this._visible) return;
    this._visible = visible;
    this.host.requestUpdate();
  }

  private _measure(): void {
    const el = this._observed as HTMLElement | undefined;
    if (!el) return;
    const box = {
      width: el.clientWidth,
      height: el.clientHeight,
      radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0,
    };
    const old = this._box;
    if (!old || old.width !== box.width || old.height !== box.height || old.radius !== box.radius) {
      this._box = box;
      this.host.requestUpdate();
    }
  }

  private _placeText(): void {
    const root = this.box();
    const text = root?.querySelector<HTMLElement>(".pb-text");
    if (!text || !this._bar || !this._box) return;
    // On the top or bottom edge the items sit in one row; on a side they stack against it
    const side = textSide(this._bar, this._box);
    text.classList.toggle("pb-stack", side === "left" || side === "right");
    text.classList.toggle("pb-against-right", side === "right");
    const { left, top } = textPlace(this._bar, this._box, text.offsetWidth, text.offsetHeight, TEXT_OFFSET, side);
    text.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    text.classList.add("placed");
  }

  /** The bar and its text, or nothing while it is off or its conditions are not met. */
  render(draw: ProgressDraw | undefined): TemplateResult {
    const probe = this._probe ? html`<div class="pb-probe" hidden>${this._probe}</div>` : nothing;
    const box = this._box;
    if (!draw || !draw.options.enabled || !this._visible || !box || !box.width || !box.height) {
      this._bar = undefined;
      return html`${probe}`;
    }
    const { options, percent, color } = draw;
    const known = percent !== undefined;
    const bar = barOf(options, box, known ? percent : 100);
    const thickness = Math.max(0, options.thickness);
    const fx = known ? effectsOf(options.effect) : NO_EFFECTS;
    const items = known && options.text.enabled ? textItems(options.text.content, percent, draw.text) : [];
    // Kept only for placing this bar's own text, so a second bar on the card never moves it
    this._bar = items.length ? bar : undefined;
    const classes = [
      "pb",
      known ? "" : "pb-unknown",
      fx.glow !== "none" ? `pb-${fx.glow}` : "",
      fx.color !== "none" ? `pb-${fx.color}` : "",
      fx.rhythm !== "none" ? `pb-${fx.rhythm}` : "",
      fx.travel === "pinwheel" ? "pb-dim" : fx.travel === "comet" || fx.travel === "marquee" ? "pb-dimmer" : "",
    ].filter(Boolean).join(" ");
    return html`${probe}<div
        class=${classes}
        style=${styleMap({ "--pb-color": color, "--pb-kr": String(Math.max(0.01, options.rhythm_speed) / 100) })}
      >
        ${thickness > 0 ? this._layers(options, bar, box, thickness, color, fx) : nothing}
      </div>
      ${items.length
        ? html`<span
            class="pb-text pb-${options.text.style}"
            style=${styleMap({ "--pb-text-color": textColor(options, color) })}
            >${items.map((item) => html`<span class="pb-item">${item}</span>`)}</span
          >`
        : nothing}`;
  }

  /**
   * The bar as one drawing (the color effect turns all of it), cut to the card's rounded shape: the track,
   * then the rhythm (the lit part's brightness), which holds the lit part:
   * the fill, its glow, and the travel inside a mask the shape of the fill.
   */
  private _layers(o: ProgressOptions, bar: Bar, box: Box, thickness: number, color: string, fx: Effects) {
    const { path, from, range, fillFrom, filled, angles } = bar;
    const { travel } = fx;
    const id = this._id;
    const spoke = o.ends === "spoke";
    const caps = o.ends === "round" ? "round" : "butt";
    const view = `0 0 ${box.width} ${box.height}`;
    const track = trackColor(o, color);
    // Spoke ends: the whole range drawn, masked by wedges from the center; otherwise a dash along the path
    const fillAngles = o.direction === "counterclockwise"
      ? [angles.start + angles.total - angles.filled, angles.filled]
      : [angles.start, angles.filled];
    const trackAngles = o.direction === "counterclockwise"
      ? [angles.start, angles.total - angles.filled]
      : [angles.start + angles.filled, angles.total - angles.filled];
    const stroke = (start: number, length: number, paint: string, cls = "", width = thickness) => svg`<path
      class=${cls}
      d=${path.d}
      style=${styleMap({
        stroke: paint,
        "stroke-width": `${width}px`,
        "stroke-linecap": spoke ? "butt" : caps,
        ...(spoke ? dash(from, range, path.length) : dash(start, length, path.length)),
      })}
    ></path>`;
    const circle = spokeCircle(box);
    const wedge = (name: string, a: number[]) => svg`<mask id=${`${id}-${name}`} maskUnits="userSpaceOnUse" x="0" y="0" width=${box.width} height=${box.height}>
        <path d=${circle.d} style=${styleMap({
          stroke: "#fff",
          "stroke-width": `${circle.width}px`,
          ...dash((a[0] / 360) * circle.length, (Math.max(0, a[1]) / 360) * circle.length, circle.length),
        })}></path>
      </mask>`;
    const masked = (name: string) => (spoke ? `url(#${id}-${name})` : "");
    const showFill = filled > 0.5;
    const showTrack = !!track && (spoke ? trackAngles[1] > 0.1 : range - filled > 0.5);
    const moving = showFill && travel !== "none";
    // Wider than the bar, so the travel's glow and round ends are not cut along the bar's sides; the pinwheel's spokes keep to the bar
    const along = svg`<mask id=${`${id}-along`} maskUnits="userSpaceOnUse" x=${-box.width} y=${-box.height} width=${box.width * 3} height=${box.height * 3}>
        ${stroke(fillFrom, filled, "#fff", "", travel === "pinwheel" ? thickness : thickness * 4)}
      </mask>`;
    // Light and blur are SVG filters, not CSS filters, which Safari and the iOS app ignore on SVG groups
    const filter = (name: string, primitives: unknown, margin = thickness * 4 + 24) => svg`<filter
        id=${`${id}-${name}`} filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"
        x=${-margin} y=${-margin} width=${box.width + 2 * margin} height=${box.height + 2 * margin}
      >${primitives}</filter>`;
    const shine = (blur: number, paint: string) => svg`<feDropShadow dx="0" dy="0" stdDeviation=${blur / 2} style=${styleMap({ "flood-color": paint })}></feDropShadow>`;
    const blur = (radius: number) => svg`<feGaussianBlur stdDeviation=${radius}></feGaussianBlur>`;
    const filters = [
      fx.glow === "halo" ? filter("halo", svg`${shine(4, color)}${shine(12, color)}`) : nothing,
      moving && travel === "comet" ? svg`${filter("tail", blur(Math.max(1, thickness / 5)))}${filter("head", shine(2, "#fff"))}` : nothing,
      moving && travel === "shimmer" ? filter("sheen", blur(2.5)) : nothing,
      moving && travel === "marquee" ? filter("lamps", svg`${shine(2, color)}${shine(5, color)}`) : nothing,
    ];
    const by = (name: string, on: boolean) => (on ? `url(#${id}-${name})` : "");
    // The bar is cut to the card's rounded shape here, not by its host, so a side's ends follow the corners while the Halo spreads outside
    const card = `url(#${id}-card)`;
    return html`<svg class="pb-layer" viewBox=${view} aria-hidden="true">
      <defs>
        ${spoke && showTrack ? wedge("track", trackAngles) : nothing}
        ${spoke && showFill ? wedge("fill", fillAngles) : nothing}
        ${moving ? along : nothing}
        ${filters}
        <clipPath id=${`${id}-card`}><rect width=${box.width} height=${box.height} rx=${box.radius} ry=${box.radius}></rect></clipPath>
      </defs>
      ${showTrack ? svg`<g clip-path=${card}><g mask=${masked("track")}>${stroke(from, range, track!, "pb-track")}</g></g>` : nothing}
        <g class="pb-rhythm"><g class="pb-lit" filter=${by("halo", fx.glow === "halo")}><g clip-path=${card}>
          ${showFill ? svg`<g mask=${masked("fill")}>${stroke(fillFrom, filled, "var(--pb-color)", "pb-fill")}</g>` : nothing}
          ${moving
            ? svg`<g mask=${masked("fill")}><g mask=${`url(#${id}-along)`}>${this._travel(travel, bar, box, thickness, o)}</g></g>`
            : nothing}
        </g></g></g>
    </svg>`;
  }

  /** The travel: light running along the fill, the way it grows. */
  private _travel(travel: Effects["travel"], bar: Bar, box: Box, t: number, o: ProgressOptions) {
    const { path, fillFrom, filled, counter } = bar;
    const total = path.length;
    const closed = !isSide(o.path);
    const loop = closed && filled >= total - 0.5;
    const k = Math.max(0.01, o.travel_speed) / 100;
    const longest = Math.min(300, filled * 0.5);
    // A closed path repeats its dashes every lap; an open one far enough apart that no copy shows
    const period = closed ? total : 2 * total + 2 * longest;
    /** Where a dash covering u0 to u1 along the fill (from its start, the way it grows) starts on the path. */
    const startOf = (u0: number, u1: number) => (counter ? fillFrom + filled - u1 : fillFrom + u0);
    /** A dash of `length` whose front runs from u0 to u1 along the fill, `back` behind the front. */
    const run = (length: number, back: number, u0: number, u1: number, seconds: number, style: Record<string, string>, cls = "pb-run") => svg`<path
      class=${cls}
      d=${path.d}
      style=${styleMap({
        "stroke-dasharray": `${length}px ${period - length}px`,
        "--pb-f": `${-startOf(u0 - back, u0 - back + length)}px`,
        "--pb-e": `${-startOf(u1 - back, u1 - back + length)}px`,
        "--pb-d": `${seconds}s`,
        ...style,
      })}
    ></path>`;

    if (travel === "comet") {
      const head = Math.max(16, longest);
      const end = loop ? total : filled + head;
      const seconds = end / TRAVEL_PACE / k;
      const n = 30;
      const tail = Array.from({ length: n }, (_, i) => {
        const length = (head * (n - i)) / n;
        const near = (i + 1) / n;
        const paint = near > 0.8 ? "color-mix(in srgb, var(--pb-color) 40%, #fff)" : near > 0.55 ? "color-mix(in srgb, var(--pb-color) 75%, #fff)" : "var(--pb-color)";
        return run(length, length, 0, end, seconds, {
          stroke: paint, opacity: "0.13", "stroke-width": `${t * (0.3 + 0.7 * near)}px`, "stroke-linecap": "round",
        });
      });
      // The head: a hard, round front edge, then white that fades into the tail behind it
      const front = t / 2;
      const core = Array.from({ length: 20 }, (_, i) => {
        const length = front + ((i + 1) / 20) * 3 * t;
        return run(length, length, 0, end, seconds, { stroke: "#fff", opacity: "0.12", "stroke-width": `${t}px` });
      });
      const dot = run(0.001, front, 0, end, seconds, { stroke: "#fff", "stroke-width": `${t}px`, "stroke-linecap": "round" });
      return svg`<g filter=${`url(#${this._id}-tail)`}>${tail}</g><g filter=${`url(#${this._id}-head)`}>${core}${dot}</g>`;
    }
    if (travel === "shimmer") {
      const scale = Math.max(0.4, filled / 1000);
      const sheen = (u0: number, u1: number, seconds: number, cls: string) => svg`<g class=${cls} filter=${`url(#${this._id}-sheen)`}>${[[110, 0.1], [70, 0.18], [40, 0.3], [16, 0.65]].map(([length, opacity]) =>
        run(length, length / 2, u0, u1, (seconds * scale) / k, { stroke: "#fff", opacity: String(opacity), "stroke-width": `${t}px` }))}</g>`;
      return svg`${sheen(-60, filled + 60, 4.2, "pb-twinkle")}${sheen(filled + 60, -60, 6.4, "pb-twinkle pb-twinkle-slow")}`;
    }
    if (travel === "marquee") {
      const laps = Math.max(1, Math.round(total / 48));
      const gap = loop ? total / (3 * laps) : 16;
      const bulbs = (spacing: number, offset: number, style: Record<string, string>, cls = "") => svg`<path
        class=${cls}
        d=${path.d}
        style=${styleMap({
          "stroke-width": `${t * 0.95}px`, "stroke-linecap": "round",
          "stroke-dasharray": `0.001px ${spacing - 0.001}px`, "stroke-dashoffset": `${-(fillFrom + offset)}px`, ...style,
        })}
      ></path>`;
      const step = 0.3 / k;
      return svg`${bulbs(gap, 0, { stroke: "var(--pb-color)", opacity: "0.28" })}<g class="pb-lamps" filter=${`url(#${this._id}-lamps)`}>${[0, 1, 2].map((j) =>
        bulbs(3 * gap, j * gap, {
          stroke: "color-mix(in srgb, var(--pb-color) 45%, #fff)",
          "animation-duration": `${0.9 / k}s`,
          "animation-delay": `${-(counter ? j : 2 - j) * step}s`,
        }, "pb-bulb"))}</g>`;
    }
    // Pinwheel: spokes from the card's center sweep around, seen only on the fill
    const cx = box.width / 2, cy = box.height / 2, reach = box.width + box.height;
    const spokes = Array.from({ length: 30 }, (_, i) => {
      const a = (i * 12 * Math.PI) / 180, b = ((i * 12 + 6) * Math.PI) / 180;
      return svg`<path d=${`M${cx} ${cy}L${cx + reach * Math.cos(a)} ${cy + reach * Math.sin(a)}L${cx + reach * Math.cos(b)} ${cy + reach * Math.sin(b)}Z`} style="fill: var(--pb-color)"></path>`;
    });
    return svg`<g class="pb-spin" style=${styleMap({
      "transform-origin": `${cx}px ${cy}px`, "animation-duration": `${12 / k}s`, "animation-direction": counter ? "reverse" : "normal",
    })}>${spokes}</g>`;
  }
}

/** Dash settings that show only `length` of a path, starting at `start`. The period is the path's length, so it wraps on a closed path. */
export function dash(start: number, length: number, total: number): Record<string, string> {
  const visible = Math.max(0, Math.min(length, total));
  return { "stroke-dasharray": `${visible}px ${total - visible}px`, "stroke-dashoffset": `${-start}px` };
}
