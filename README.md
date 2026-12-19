# progress-border

A progress bar along a Home Assistant card's border, shared by GizmoGoody's cards ([Border Card](https://github.com/GizmoGoody/border-card) and [Prusa Connect Card](https://github.com/GizmoGoody/prusa-connect-card)), so the bar has the same options, looks and editor fields in each card.

Each card bundles it into its own file. Users install only the card.

## Install

```sh
npm install github:GizmoGoody/progress-border#v0.4.0
```

`lit` 3 is a peer dependency: the card's own copy is used.

## Options

Each card keeps the options in its own group (`progress` in Border Card, `progress_edge` in Prusa Connect Card). A card may set its own defaults.

| Option | Default | Values |
| --- | --- | --- |
| `enabled` | `false` | `true` or `false` |
| `path` | `full` | `full` (the whole border), `top`, `right`, `bottom`, `left`, or `custom` (between `start` and `end`) |
| `start_at` | `top` | With `path: full`: the side whose middle the bar starts from |
| `start`, `end` | `0`, `360` | With `path: custom`: the angles, in degrees clockwise from the top's middle |
| `starts_at`, `ends_at` | `0`, `100` | Along one side: where the bar starts and ends, in % of the side, the way it grows |
| `thickness` | `4` | 0 to 50 px |
| `direction` | `clockwise` | `clockwise` or `counterclockwise` |
| `ends` | `straight` | `straight`, `round`, or `spoke` (pointing at the card's center; with `full` and `custom`) |
| `color` | the card's | Any color, `thresholds`, or a value the card adds (Prusa: `state`) |
| `thresholds` | `[{below: 20, color: error}, {below: 60, color: warning}, {color: success}]` | With `color: thresholds`: the color of the range the progress is in, lowest first |
| `track` | `none` | The unfilled part: `none`, `match` (the bar's color, dimmed), or `custom` (`track_color`, dimmed) |
| `effect` | none | One effect, or a list with at most one of each kind (see Effects) |
| `rhythm_speed`, `travel_speed` | `100` | How fast the rhythm and the travel run, in % of their normal speed (above 0) |
| `text.enabled` | `false` | The text over the card, just inside its edge by the bar: at the bar's start until it fits inside the filled part, then just short of the fill's tip |
| `text.style` | `outlined` | `outlined`, `filled` or `plain` |
| `text.content` | `[value]` | The items the text shows, in this order: `value` (the progress in %) and the card's own (Prusa: `remaining`). Along the top or bottom edge they sit in one row; along the left or right side they stack, lined up against that side |
| `text.color` | `bar` | `bar` (the bar's color) or any color |
| `visibility` | always | Home Assistant's visibility conditions, as in a card's Visibility tab |

## Effects

| Kind | Effects |
| --- | --- |
| Glow | `halo`: soft light spreads from the bar, inside and out |
| Color | `rainbow`: the color cycles through the rainbow |
| Rhythm | `breathe` (slowly fades out and back in) or `flicker` (stutters like a neon sign); the glow follows, the track does not |
| Travel | `shimmer` (soft sheens drift both ways), `comet` (a white head with a fading tail), `marquee` (lights blink in turn, like a theater sign) or `pinwheel` (spokes from the card's center sweep around); along the filled part only |

```yaml
effect:
  - halo
  - flicker
rhythm_speed: 150
```

Version 0.4.0 renamed `glow` to `halo` and `chase` to `pinwheel`, and removed `pulse` (use `halo` with `breathe`). `checkProgress` names the replacement.

## Values from entities

A card may let numbers and colors be an entity ID; the entity's state is then the value.

- `readEntities(given, hass)` reads them; `barEntities(given)` lists them, so the card updates when one changes.
- `resolveNumber`, `resolveColor` and `isEntityId` read single values.
- In the editor, `bindEntities(schema, paths, hass, data)` turns each field in `paths` (such as `PROGRESS_BINDABLE`) into Home Assistant's choose selector: a Value or Entity toggle over one field. The entity picker lists only the entities whose state fits (a number, or a color). `toChoose` and `fromChoose` convert the form's data, and keep each field's choice while no entity is picked.

## Progress from an entity

For a card whose progress comes from any entity: `entity`, `attribute`, `min_value` and `max_value` (default 0 and 100, each may be an entity ID).

- `sourcePercent(source, hass)` gives the progress; `sourceText` gives the `state` and `attribute` text items (`SOURCE_ITEMS`), as Home Assistant formats them.
- `sourceSchema(hass, source)` gives the fields (the entity picker lists entities with a number in their state or an attribute); `checkSource`, `minimalSource` and `sourceEntities` check, trim and list them.

## Use

```ts
import { barColor, checkProgress, progressOptions, ProgressBorder, progressStyles } from "@gizmogoody/progress-border";

class MyCard extends LitElement {
  static styles = [myStyles, progressStyles];
  // The element the bar covers: positioned, with the card's corner radius; it must not clip, so the glow shows
  private _progress = new ProgressBorder(this, () => this.renderRoot.querySelector(".over"));

  render() {
    const options = progressOptions(this._config.progress, { enabled: true });
    this._progress.watch(options.visibility, this.hass, this.preview);
    const color = barColor(options, percent, "var(--primary-color)");
    return html`...<div class="over">${this._progress.render({ options, percent, color, text: { remaining: "1h 5m" } })}</div>`;
  }
}
```

- `checkProgress(given, "progress", colors, entities, items)` throws an error that names the first wrong option; `items` names the card's own text items.
- `text` passes the card's own text items by name; `value`, the progress, is filled in by the bar.
- `ProgressBorder.watch(conditions, hass, editing)` follows the visibility conditions with Home Assistant's own conditional card, so every condition works as it does on any card. Pass the card's `preview` as `editing`: while the card is edited, the bar shows whatever its conditions say, as Home Assistant shows a hidden card. A card may show a sample value then, when it has none.
- For the editor: `progressSchema` gives the fields (`EditorCard.effects: false` leaves the effects out, for a card that sets them elsewhere; `effectSchema`, `effectFormData` and `effectFromForm` give them on their own) (with help for the option chosen), `progressFormData` and `progressFromForm` convert to and from the form, `minimalProgress` leaves out what does nothing and the defaults, and `loadConditionsEditor` loads Home Assistant's `ha-card-conditions-editor` the way Home Assistant does.

## License

MIT
