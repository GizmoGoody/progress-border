// Where the bar runs on a card of a given size: its path, the part of the
// path it may fill, the part filled, and where its text sits.
import type { ProgressOptions, Side } from "./options.js";
import { isSide } from "./options.js";

/** Angle of each side's center, in degrees clockwise from the top. */
export const SIDE_ANGLES: Record<Side, number> = { top: 0, right: 90, bottom: 180, left: 270 };

export interface Box {
  width: number;
  height: number;
  radius: number;
}

export interface StrokePath {
  d: string;
  length: number;
  pointAt(distance: number): [number, number];
  /** Length along the path where a ray from the card's center at this angle meets it. */
  lengthAtAngle(angle: number): number;
}

interface Segment {
  length: number;
  pointAt(fraction: number): [number, number];
}

function line(x0: number, y0: number, x1: number, y1: number): Segment {
  return { length: Math.hypot(x1 - x0, y1 - y0), pointAt: (f) => [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f] };
}

/** A quarter arc; angles in degrees, 0 pointing right, 90 pointing down. */
function arc(cx: number, cy: number, r: number, from: number): Segment {
  return {
    length: (Math.PI * r) / 2,
    pointAt: (f) => {
      const a = ((from + 90 * f) * Math.PI) / 180;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    },
  };
}

function strokePath(d: string, segments: Segment[], width: number, height: number): StrokePath {
  const length = segments.reduce((sum, s) => sum + s.length, 0);
  const pointAt = (distance: number): [number, number] => {
    let rest = length ? ((distance % length) + length) % length : 0;
    if (distance === length) rest = length;
    for (const s of segments) {
      if (rest <= s.length || s === segments[segments.length - 1]) return s.pointAt(s.length ? Math.min(rest / s.length, 1) : 0);
      rest -= s.length;
    }
    return [0, 0];
  };
  const lengthAtAngle = (angle: number): number => {
    const want = ((angle % 360) + 360) % 360;
    const steps = Math.max(360, Math.ceil(length));
    let best = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < steps; i++) {
      const distance = (i / steps) * length;
      const [x, y] = pointAt(distance);
      const a = ((Math.atan2(x - width / 2, height / 2 - y) * 180) / Math.PI + 360) % 360;
      const diff = Math.min(Math.abs(a - want), 360 - Math.abs(a - want));
      if (diff < bestDiff) {
        bestDiff = diff;
        best = distance;
      }
    }
    return best;
  };
  return { d, length, pointAt, lengthAtAngle };
}

/** A rounded rectangle along the middle of the bar, starting at the top's middle and running clockwise. */
export function outlinePath(width: number, height: number, thickness: number, radius: number): StrokePath {
  const h = thickness / 2;
  const [x0, y0, x1, y1] = [h, h, width - h, height - h];
  const r = Math.max(0, Math.min(radius - h, (x1 - x0) / 2, (y1 - y0) / 2));
  const cx = width / 2;
  const d =
    `M${cx} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}` +
    `H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z`;
  return strokePath(
    d,
    [
      line(cx, y0, x1 - r, y0),
      arc(x1 - r, y0 + r, r, -90),
      line(x1, y0 + r, x1, y1 - r),
      arc(x1 - r, y1 - r, r, 0),
      line(x1 - r, y1, x0 + r, y1),
      arc(x0 + r, y1 - r, r, 90),
      line(x0, y1 - r, x0, y0 + r),
      arc(x0 + r, y0 + r, r, 180),
      line(x0 + r, y0, cx, y0),
    ],
    width,
    height,
  );
}

/**
 * A straight line along one side, drawn clockwise for that side (left to
 * right on the top, top to bottom on the right, right to left on the
 * bottom, bottom to top on the left). It runs the side's whole length, and
 * the card's rounded corners clip its ends.
 */
export function sidePath(side: Side, width: number, height: number, thickness: number): StrokePath {
  const h = thickness / 2;
  const points: Record<Side, [number, number, number, number]> = {
    top: [0, h, width, h],
    right: [width - h, 0, width - h, height],
    bottom: [width, height - h, 0, height - h],
    left: [h, height, h, 0],
  };
  const [x0, y0, x1, y1] = points[side];
  return strokePath(`M${x0} ${y0}L${x1} ${y1}`, [line(x0, y0, x1, y1)], width, height);
}

/** The bar on a card: its path, and the part it may fill (from, range) and fills (fillFrom, filled), as lengths along the path. */
export interface Bar {
  path: StrokePath;
  from: number;
  range: number;
  fillFrom: number;
  filled: number;
  /** Where the fill ends as it grows. */
  tip: number;
  counter: boolean;
  /** For spoke ends: the angles (degrees clockwise from the top) of the range's start, and its sweep, and the fill's sweep. */
  angles: { start: number; total: number; filled: number };
}

/** The bar for these options on this box, with the progress (0 to 100). */
export function barOf(options: ProgressOptions, box: Box, percent: number): Bar {
  const thickness = Math.max(0, options.thickness);
  const counter = options.direction === "counterclockwise";
  const share = Math.max(0, Math.min(100, percent)) / 100;
  const side = isSide(options.path) ? options.path : undefined;
  const path = side
    ? sidePath(side, box.width, box.height, thickness)
    : outlinePath(box.width, box.height, thickness, box.radius);
  let from = 0;
  let range = path.length;
  let start = 0;
  let total = 360;
  if (side) {
    // starts_at and ends_at are measured the way the bar grows
    let a = Math.max(0, Math.min(100, options.starts_at)) / 100;
    let b = Math.max(0, Math.min(100, options.ends_at)) / 100;
    if (a > b) [a, b] = [b, a];
    from = (counter ? 1 - b : a) * path.length;
    range = (b - a) * path.length;
    start = SIDE_ANGLES[side];
  } else if (options.path === "custom") {
    start = options.start;
    total = options.end - options.start;
    if (total <= 0) total += 360;
    from = path.lengthAtAngle(start);
    range = path.lengthAtAngle(start + total) - from;
    if (range <= 0) range += path.length;
  } else {
    start = SIDE_ANGLES[options.start_at] ?? 0;
    from = path.lengthAtAngle(start);
  }
  const filled = share * range;
  const fillFrom = counter ? from + range - filled : from;
  return {
    path,
    from,
    range,
    fillFrom,
    filled,
    tip: counter ? fillFrom : from + filled,
    counter,
    angles: { start, total, filled: share * total },
  };
}

/**
 * Where the text sits (its top left corner), over the card and `offset`
 * inside the card's edge nearest the bar. Along the bar it stays at the
 * bar's start, `offset` in, until it fits inside the filled part; then it
 * ends `offset` short of the fill's tip and moves with it. It always stays
 * inside the card.
 */
export function textPlace(bar: Bar, box: Box, w: number, h: number, offset: number, side?: Side): { left: number; top: number } {
  const { path, from, range, tip, counter } = bar;
  // How much of the path the text takes up where the tip is: its width along a side, its height up one
  const [x0, y0] = path.pointAt(tip - 1);
  const [x1, y1] = path.pointAt(tip + 1);
  const run = Math.hypot(x1 - x0, y1 - y0) || 1;
  const size = (Math.abs(x1 - x0) / run) * w + (Math.abs(y1 - y0) / run) * h;
  const low = from + offset + size / 2;
  const high = from + range - offset - size / 2;
  const wanted = counter ? tip + offset + size / 2 : tip - offset - size / 2;
  const middle = high < low ? from + range / 2 : Math.max(low, Math.min(high, wanted));
  const [x, y] = path.pointAt(middle);
  // Against the side given, or the card's edge nearest that point
  const nearest = side ?? nearestSide(box, x, y);
  let left = x - w / 2;
  let top = y - h / 2;
  if (nearest === "top") top = offset;
  else if (nearest === "bottom") top = box.height - h - offset;
  else if (nearest === "left") left = offset;
  else left = box.width - w - offset;
  return {
    left: Math.max(offset, Math.min(box.width - w - offset, left)),
    top: Math.max(offset, Math.min(box.height - h - offset, top)),
  };
}

/** The card's edge nearest a point. */
function nearestSide(box: Box, x: number, y: number): Side {
  const edges: [number, Side][] = [[y, "top"], [box.width - x, "right"], [box.height - y, "bottom"], [x, "left"]];
  return edges.reduce((a, b) => (b[0] < a[0] ? b : a))[1];
}

/** The card's edge the text sits against: the one nearest the fill's tip. */
export function textSide(bar: Bar, box: Box): Side {
  const [x, y] = bar.path.pointAt(Math.max(bar.from, Math.min(bar.from + bar.range, bar.tip)));
  return nearestSide(box, x, y);
}

/**
 * For spoke ends: a circle around the box's center, starting at the top and running clockwise, whose
 * stroke reaches from the center past the corners. A dash along it covers a wedge between two angles,
 * and the dash can be animated like the bar's own.
 */
export function spokeCircle(box: Box): { d: string; length: number; width: number } {
  const cx = box.width / 2;
  const cy = box.height / 2;
  const r = Math.hypot(box.width, box.height) / 2 + 1;
  return {
    d: `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r}`,
    length: 2 * Math.PI * r,
    width: 2 * r,
  };
}
