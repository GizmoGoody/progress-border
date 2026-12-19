import { describe, expect, it } from "vitest";
import {
  barColor, barOf, checkProgress, minimalProgress, outlinePath, progressFormData, progressFromForm,
  progressOptions, progressSchema, sidePath, textColor, textItems, textPlace, textSide, thresholdColor, thresholdsOf,
} from "../src/index";

const box = { width: 400, height: 100, radius: 12 };
const card = { items: [["remaining", "Time remaining"]] as [string, string][] };

describe("options", () => {
  it("fills in the defaults, the card's over the package's, the given over both", () => {
    const o = progressOptions({ thickness: 6, text: { style: "plain" } }, { enabled: true, track: "match", text: { enabled: false } });
    expect(o.enabled).toBe(true);
    expect(o.track).toBe("match");
    expect(o.thickness).toBe(6);
    expect(o.text).toEqual({ enabled: false, style: "plain", content: ["value"], color: "bar" });
  });

  it("offers spoke ends only around the border", () => {
    expect(progressOptions({ path: "top", ends: "spoke" }).ends).toBe("straight");
    expect(progressOptions({ path: "custom", ends: "spoke" }).ends).toBe("spoke");
  });

  it("names a wrong option", () => {
    expect(() => checkProgress({ path: "around" }, "progress_edge")).toThrow(/progress_edge.path/);
    expect(() => checkProgress({ thickness: 60 }, "progress")).toThrow(/0 to 50/);
    expect(() => checkProgress({ text: { style: "boxed" } }, "progress")).toThrow(/text.style/);
    expect(() => checkProgress({ visibility: {} }, "progress")).toThrow(/visibility/);
    expect(() => checkProgress({ thickness: "input_number.t" }, "progress", [], true)).not.toThrow();
    expect(() => checkProgress({ path: "left", text: { style: "filled" } }, "progress")).not.toThrow();
  });

  it("works out the thresholds' color", () => {
    const ranges = thresholdsOf({ thresholds: [{ color: "blue" }, { below: 50, color: "purple" }, { below: 10, color: "pink" }] });
    expect(ranges.map((r) => r.color)).toEqual(["pink", "purple", "blue"]);
    expect(thresholdColor(ranges, 5)).toBe("pink");
    expect(thresholdColor(ranges, 50)).toBe("blue");
    expect(barColor({ color: "thresholds", thresholds: ranges }, 30, "own")).toBe("var(--purple-color)");
    expect(barColor({ color: "thresholds", thresholds: ranges }, undefined, "own")).toBe("own");
    expect(barColor({ color: undefined, thresholds: [] }, 30, "own")).toBe("own");
  });

  it("gives the text the bar's color unless another is set", () => {
    expect(textColor(progressOptions({}), "red")).toBe("red");
    expect(textColor(progressOptions({ text: { color: "blue" } }), "red")).toBe("var(--blue-color)");
  });

  it("fills in the text's items in the order chosen, leaving out empty ones", () => {
    expect(textItems(["value"], 42.4)).toEqual(["42%"]);
    expect(textItems(["remaining", "value"], 42, { remaining: "1h 5m" })).toEqual(["1h 5m", "42%"]);
    expect(textItems(["value", "remaining"], 42, { remaining: "" })).toEqual(["42%"]);
  });

  it("accepts only the card's own items and value as content", () => {
    expect(() => checkProgress({ text: { content: ["value", "remaining"] } }, "p", [], false, ["remaining"])).not.toThrow();
    expect(() => checkProgress({ text: { content: ["remaining"] } }, "p")).toThrow("p.text.content must be a list of value");
    expect(() => checkProgress({ text: { content: "value" } }, "p")).toThrow();
  });

  it("offers the items as a sortable list in the editor", () => {
    const text = progressSchema({}, card).find((f) => f.name === "text") as { schema: Record<string, any>[] };
    const content = text.schema.find((f) => f.name === "content")!;
    expect(content.selector.select.reorder).toBe(true);
    expect(content.selector.select.options.map((o: any) => o.value)).toEqual(["value", "remaining"]);
  });
});

describe("geometry", () => {
  it("puts the text against the edge nearest the fill's tip", () => {
    const full = (percent: number) => barOf(progressOptions({ path: "full" }), box, percent);
    expect(textSide(full(5), box)).toBe("top");
    expect(textSide(full(25), box)).toBe("right");
    expect(textSide(full(50), box)).toBe("bottom");
    expect(textSide(barOf(progressOptions({ path: "left" }), box, 50), box)).toBe("left");
  });

  it("runs a side clockwise for that side", () => {
    expect(sidePath("top", 400, 100, 4).d).toBe("M0 2L400 2");
    expect(sidePath("bottom", 400, 100, 4).d).toBe("M400 98L0 98");
  });

  it("starts the full border at the top's middle", () => {
    const path = outlinePath(400, 100, 4, 12);
    expect(path.pointAt(0)).toEqual([200, 2]);
    expect(path.lengthAtAngle(0)).toBeCloseTo(0, 0);
  });

  it("measures starts_at and ends_at the way the bar grows", () => {
    const cw = barOf(progressOptions({ path: "top", starts_at: 10, ends_at: 60 }), box, 50);
    expect([cw.from, cw.range, cw.fillFrom, cw.filled]).toEqual([40, 200, 40, 100]);
    const ccw = barOf(progressOptions({ path: "top", starts_at: 10, ends_at: 60, direction: "counterclockwise" }), box, 50);
    // From the right: 10% in is 360, 60% in is 160; half grows from 360 back to 260
    expect([ccw.from, ccw.range, ccw.fillFrom, ccw.filled, ccw.tip]).toEqual([160, 200, 260, 100, 260]);
  });

  it("sweeps a custom path between its angles", () => {
    const bar = barOf(progressOptions({ path: "custom", start: 90, end: 270 }), box, 50);
    expect(bar.angles).toEqual({ start: 90, total: 180, filled: 90 });
    expect(bar.range).toBeCloseTo(bar.path.length / 2, -1);
  });

  it("keeps the text at the bar's start, then just short of the tip", () => {
    const at = (percent: number, direction: "clockwise" | "counterclockwise" = "clockwise") =>
      textPlace(barOf(progressOptions({ path: "top", direction }), box, percent), box, 30, 16, 4);
    expect(at(2)).toEqual({ left: 4, top: 4 });
    expect(at(50)).toEqual({ left: 200 - 4 - 30, top: 4 });
    expect(at(100)).toEqual({ left: 400 - 4 - 30, top: 4 });
    expect(at(2, "counterclockwise")).toEqual({ left: 400 - 4 - 30, top: 4 });
    expect(at(50, "counterclockwise")).toEqual({ left: 204, top: 4 });
  });

  it("keeps the text inside the card at the corners of the full border", () => {
    const place = textPlace(barOf(progressOptions({ path: "full" }), box, 30), box, 30, 16, 4);
    expect(place.left).toBe(400 - 30 - 4);
    expect(place.top).toBeGreaterThanOrEqual(4);
    expect(place.top).toBeLessThanOrEqual(100 - 16 - 4);
  });
});

describe("editor", () => {
  it("shows only the fields the choices use", () => {
    const names = (given: object) => JSON.stringify(progressSchema(given, card));
    expect(names({ path: "full" })).toContain('"start_at"');
    expect(names({ path: "top" })).not.toContain('"start_at"');
    expect(names({ path: "top" })).toContain('"starts_at"');
    expect(names({ path: "custom" })).toContain('"start"');
    expect(names({ path: "top" })).not.toContain('"spoke"');
    expect(names({ color: "thresholds" })).toContain('"color_3"');
    expect(names({ track: "custom" })).toContain('"track_color"');
  });

  it("gives each switch one help line", () => {
    const schema = progressSchema({}, card) as { name: string; helper?: string; schema?: { name: string; helper?: string }[] }[];
    expect(schema.find((i) => i.name === "enabled")?.helper).toBe("Shows the progress bar along the card's border.");
    expect(schema.find((i) => i.name === "text")?.schema?.find((i) => i.name === "enabled")?.helper).toBeTruthy();
  });

  it("names the way the bar grows for the path chosen", () => {
    const help = (given: object) => (progressSchema(given, card).find((i) => i.name === "direction") as { helper: string }).helper;
    expect(help({ path: "left" })).toBe("The bar grows from bottom to top.");
    expect(help({ path: "full", direction: "counterclockwise" })).toBe("The bar grows counterclockwise around the card.");
  });

  it("turns the thresholds into the form's ranges and back", () => {
    const data = progressFormData({ color: "thresholds" }, card);
    expect([data.color_1, data.split_1, data.color_3]).toEqual(["error", 20, "success"]);
    const back = progressFromForm({ ...data, split_2: 75, color_3: "blue" });
    expect(back.thresholds).toEqual([{ below: 20, color: "error" }, { below: 75, color: "warning" }, { color: "blue" }]);
  });

  it("leaves out what does nothing, and the defaults", () => {
    expect(minimalProgress({ path: "top", start: 10, start_at: "left", thickness: 4, text: { enabled: false } })).toEqual({ path: "top" });
    expect(minimalProgress({ path: "full", starts_at: 10, track_color: "red", thresholds: [] })).toBeUndefined();
    expect(minimalProgress({ enabled: true }, { enabled: true })).toBeUndefined();
    expect(minimalProgress({ visibility: [{ condition: "state" }] })).toEqual({ visibility: [{ condition: "state" }] });
    expect(minimalProgress({ visibility: [] })).toEqual({ visibility: [] });
  });
});
