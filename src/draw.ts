// The bar on a card: a Lit controller that measures the card, draws the
// bar and its text, places the text, and follows the bar's visibility
// conditions with Home Assistant's own conditional card.
import { html, nothing, svg, type ReactiveController, type ReactiveControllerHost, type TemplateResult } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { barOf, spokeCircle, textPlace, textSide, type Bar, type Box } from "./geometry.js";
import { isSide, textColor, textItems, toCssColor, type ProgressOptions } from "./options.js";

/** How far the text sits inside the card's edge, and from the bar's start or tip (px). */
export const TEXT_OFFSET = 4;
/** The strength of a track's color, so the fill always stands out. */
export const TRACK_STRENGTH = "30%";

const MOVING = new Set(["shimmer", "comet", "chase"]);
const COMET_TAIL = [1, 0.75, 0.5, 0.3, 0.15];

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
    this._bar = known ? bar : undefined;
    const thickness = Math.max(0, options.thickness);
    const effect = known ? options.effect : "none";
    const items = known && options.text.enabled ? textItems(options.text.content, percent, draw.text) : [];
    return html`${probe}<div
        class="pb ${known ? "" : "pb-unknown"} pb-${effect}"
        style=${styleMap({ "--pb-color": color })}
      >
        ${thickness > 0 ? this._layers(options, bar, box, thickness, color, effect, known) : nothing}
      </div>
      ${items.length
        ? html`<span
            class="pb-text pb-${options.text.style}"
            style=${styleMap({ "--pb-text-color": textColor(options, color) })}
            >${items.map((item) => html`<span class="pb-item">${item}</span>`)}</span
          >`
        : nothing}`;
  }

  private _layers(o: ProgressOptions, bar: Bar, box: Box, thickness: number, color: string, effect: string, known: boolean) {
    const { path, from, range, fillFrom, filled, angles } = bar;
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
    const stroke = (start: number, length: number, paint: string, extra: Record<string, string> = {}) => svg`<path
      d=${path.d}
      style=${styleMap({
        stroke: paint,
        "stroke-width": `${thickness}px`,
        "stroke-linecap": spoke ? "butt" : caps,
        ...(spoke ? dash(from, range, path.length) : dash(start, length, path.length)),
        ...extra,
      })}
    ></path>`;
    const circle = spokeCircle(box);
    const wedge = (id: string, a: number[]) => svg`<mask id=${id} maskUnits="userSpaceOnUse" x="0" y="0" width=${box.width} height=${box.height}>
        <path d=${circle.d} style=${styleMap({
          stroke: "#fff",
          "stroke-width": `${circle.width}px`,
          ...dash((a[0] / 360) * circle.length, (Math.max(0, a[1]) / 360) * circle.length, circle.length),
        })}></path>
      </mask>`;
    const showFill = filled > 0.5;
    return html`
      ${track && (spoke ? trackAngles[1] > 0.1 : range - filled > 0.5)
        ? html`<svg class="pb-layer pb-track" viewBox=${view} aria-hidden="true">
            ${spoke ? wedge("pb-track-wedge", trackAngles) : nothing}
            <g mask=${spoke ? "url(#pb-track-wedge)" : ""}>${stroke(from, range, track)}</g>
          </svg>`
        : nothing}
      ${showFill
        ? html`<svg class="pb-layer pb-fill" viewBox=${view} aria-hidden="true">
            ${spoke ? wedge("pb-fill-wedge", fillAngles) : nothing}
            <g mask=${spoke ? "url(#pb-fill-wedge)" : ""}>${stroke(fillFrom, filled, "var(--pb-color)")}</g>
          </svg>`
        : nothing}
      ${known && showFill && MOVING.has(effect)
        ? html`<svg class="pb-layer pb-moving" viewBox=${view} aria-hidden="true">
            ${spoke ? wedge("pb-move-wedge", fillAngles) : nothing}
            <defs>
              <mask id="pb-fill-mask" maskUnits="userSpaceOnUse" x="0" y="0" width=${box.width} height=${box.height}>
                ${svg`<path d=${path.d} style=${styleMap({
                  fill: "none", stroke: "#fff", "stroke-width": `${thickness}px`, "stroke-linecap": spoke ? "butt" : caps,
                  ...(spoke ? dash(from, range, path.length) : dash(fillFrom, filled, path.length)),
                })}></path>`}
              </mask>
            </defs>
            <g mask=${spoke ? "url(#pb-move-wedge)" : ""}><g mask="url(#pb-fill-mask)">
              ${this._moving(effect, path.d, path.length, thickness, fillFrom, filled, bar.counter, !isSide(o.path))}
            </g></g>
          </svg>`
        : nothing}
    `;
  }

  /** The moving effects: a shine or a comet running along the fill the way it grows, or dashes chasing along it. */
  private _moving(effect: string, d: string, total: number, thickness: number, start: number, length: number, counter: boolean, closed: boolean) {
    /**
     * A dash whose head runs from the fill's start to `longest` past its tip, the way the fill
     * grows, so dashes of different lengths run together. On a closed path a second copy, one
     * path length back, draws the part past the path's own start.
     */
    const run = (dashLength: number, longest: number, paint: string, opacity = 1, seconds = 2.5) => {
      const [head0, head1] = counter ? [start + length, start - longest] : [start, start + length + longest];
      const [x0, x1] = counter ? [head0, head1] : [head0 - dashLength, head1 - dashLength];
      return (closed ? [0, total] : [0]).map((shift) => svg`<path d=${d} class="pb-run" style=${styleMap({
        stroke: paint,
        opacity: String(opacity),
        "stroke-width": `${thickness}px`,
        "stroke-dasharray": `${dashLength}px ${total + dashLength}px`,
        "--pb-run-from": `${-(x0 - shift)}px`,
        "--pb-run-to": `${-(x1 - shift)}px`,
        "animation-duration": `${seconds}s`,
      })}></path>`);
    };
    if (effect === "shimmer") {
      const shine = Math.max(12, length * 0.15);
      return run(shine, shine, "rgba(255, 255, 255, 0.8)", 1, 3);
    }
    if (effect === "comet") {
      const head = Math.max(16, length * 0.2);
      // The longest, faintest part of the tail first, and the white head on top
      return COMET_TAIL.map((opacity, i) => run(head * ((i + 1) / COMET_TAIL.length), head, i === 0 ? "#fff" : "var(--pb-color)", opacity)).reverse();
    }
    const step = Math.max(4, thickness * 1.5);
    return svg`<path d=${d} class="pb-dashes" style=${styleMap({
      stroke: "var(--pb-color)",
      "stroke-width": `${thickness}px`,
      "stroke-dasharray": `${step}px ${step}px`,
      "--pb-chase-step": `${(counter ? 2 : -2) * step}px`,
    })}></path>`;
  }
}

/** Dash settings that show only `length` of a path, starting at `start`. The period is the path's length, so it wraps on a closed path. */
export function dash(start: number, length: number, total: number): Record<string, string> {
  const visible = Math.max(0, Math.min(length, total));
  return { "stroke-dasharray": `${visible}px ${total - visible}px`, "stroke-dashoffset": `${-start}px` };
}
