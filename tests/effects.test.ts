import { describe, expect, it } from "vitest";
import {
  checkProgress, checkSource, effectFormData, effectFromForm, effectList, effectsOf, entityChoice, fittingEntities,
  fromChoose, minimalProgress, minimalSource, progressFormData, progressFromForm, progressOptions, readEntities,
  sourcePercent, toChoose,
} from "../src/index";

const hass = {
  states: {
    "input_number.width": { state: "8", attributes: {} },
    "input_text.color": { state: "#ff0000", attributes: {} },
    "sensor.mode": { state: "printing", attributes: {} },
    "light.lamp": { state: "on", attributes: { brightness: 128 } },
  },
};

describe("effects", () => {
  it("takes one effect, a list, or none", () => {
    expect(effectList("halo")).toEqual(["halo"]);
    expect(effectList(["halo", "flicker"])).toEqual(["halo", "flicker"]);
    expect(effectList("none")).toEqual([]);
    expect(effectList(undefined)).toEqual([]);
    expect(progressOptions({ effect: "comet" }).effect).toEqual(["comet"]);
  });

  it("sorts the effects by kind", () => {
    expect(effectsOf(["flicker", "halo"])).toEqual({ glow: "halo", color: "none", rhythm: "flicker", travel: "none" });
  });

  it("names the replacement of an old effect", () => {
    expect(() => checkProgress({ effect: "glow" }, "progress")).toThrow("progress.effect: glow is renamed halo");
    expect(() => checkProgress({ effect: ["pulse"] }, "progress")).toThrow(/use halo with breathe/);
    expect(() => checkProgress({ effect: "chase" }, "progress")).toThrow(/renamed pinwheel/);
  });

  it("allows one effect of each kind", () => {
    expect(() => checkProgress({ effect: ["halo", "rainbow", "flicker", "comet"] }, "progress")).not.toThrow();
    expect(() => checkProgress({ effect: ["breathe", "flicker"] }, "progress")).toThrow("progress.effect has breathe and flicker; use only one of them");
  });

  it("allows any speed above 0, or an entity", () => {
    expect(() => checkProgress({ travel_speed: 1000 }, "progress")).not.toThrow();
    expect(() => checkProgress({ rhythm_speed: 0 }, "progress")).toThrow(/above 0/);
    expect(() => checkProgress({ rhythm_speed: "input_number.width" as never }, "progress", [], true)).not.toThrow();
  });

  it("shows the effects as one field per kind and saves them back", () => {
    const data = effectFormData({ effect: ["halo", "comet"], travel_speed: 150 });
    expect(data).toMatchObject({ effect_glow: "halo", effect_rhythm: "none", effect_travel: "comet", rhythm_speed: 100, travel_speed: 150 });
    expect(effectFromForm({ ...data, effect_travel: "none" }).effect).toBe("halo");
    expect(effectFromForm({ ...data, effect_rhythm: "flicker" }).effect).toEqual(["halo", "flicker", "comet"]);
    expect("effect" in effectFromForm({ ...data, effect_glow: "none", effect_travel: "none" })).toBe(false);
  });

  it("leaves the effects out of the bar's fields when the card sets them elsewhere", () => {
    expect("effect_glow" in progressFormData({}, { effects: false })).toBe(false);
    expect(progressFromForm(progressFormData({ effect: "halo" }, {}), {}).effect).toBe("halo");
  });

  it("leaves no effects and normal speeds out of the YAML", () => {
    expect(minimalProgress({ enabled: true, effect: "none", rhythm_speed: 100, travel_speed: 100 })).toEqual({ enabled: true });
    expect(minimalProgress({ enabled: true, effect: ["halo"] })).toEqual({ enabled: true, effect: ["halo"] });
  });
});

describe("entities", () => {
  it("lists only the entities that fit", () => {
    // Node has no CSS.supports, which reads a CSS color in the browser
    (globalThis as { CSS?: unknown }).CSS = { supports: (_: string, value: string) => value.startsWith("#") };
    expect(fittingEntities("number", hass)).toEqual(["input_number.width"]);
    expect(fittingEntities("color", hass)).toEqual(["input_text.color"]);
  });

  it("offers a value or a fitting entity, and keeps the one chosen", () => {
    const choose = entityChoice({ number: {} }, "number", hass, "sensor.mode") as any;
    expect(choose.choose.choices.Value.selector).toEqual({ number: {} });
    expect(choose.choose.choices.Entity.selector.entity.include_entities).toEqual(["input_number.width", "sensor.mode"]);
  });

  it("turns values and entity IDs into choices and back", () => {
    const choices = {};
    const data = toChoose({ thickness: 4, text: { color: "input_text.color" } }, ["thickness", "text.color", "start"]);
    expect(data).toEqual({
      thickness: { active_choice: "Value", Value: 4 },
      text: { color: { active_choice: "Entity", Entity: "input_text.color" } },
      start: { active_choice: "Value" },
    });
    expect(fromChoose(data, ["thickness", "text.color", "start"], choices)).toEqual({ thickness: 4, text: { color: "input_text.color" } });
  });

  it("keeps Entity chosen until an entity is picked", () => {
    const choices: Record<string, string> = {};
    fromChoose({ thickness: { active_choice: "Entity", Value: 4 } }, ["thickness"], choices);
    expect(choices.thickness).toBe("Entity");
    expect(toChoose({}, ["thickness"], choices)).toEqual({ thickness: { active_choice: "Entity" } });
  });

  it("reads entity IDs, the speeds too", () => {
    expect(readEntities({ thickness: "input_number.width" as never, travel_speed: "input_number.width" as never }, hass)).toMatchObject({
      thickness: 8, travel_speed: 8,
    });
  });
});

describe("source", () => {
  it("works out the progress from a state or an attribute", () => {
    expect(sourcePercent({ entity: "input_number.width", max_value: 16 }, hass)).toBe(50);
    expect(sourcePercent({ entity: "light.lamp", attribute: "brightness", max_value: 256 }, hass)).toBe(50);
    expect(sourcePercent({ entity: "sensor.mode" }, hass)).toBeUndefined();
  });

  it("checks its options and leaves the defaults out", () => {
    expect(() => checkSource({ min_value: "low" }, "progress")).toThrow("progress.min_value must be a number or an entity ID");
    expect(minimalSource({ entity: "sensor.x", min_value: 0, max_value: 100, attribute: "" })).toEqual({ entity: "sensor.x" });
  });
});
