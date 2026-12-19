import { css } from "lit";

/**
 * The bar's styles, for the host card's styles. The bar fills the element it
 * is rendered in (positioned, with the card's corners, clipping what it holds).
 */
export const progressStyles = css`
  .pb-probe { display: none; }
  .pb { position: absolute; inset: 0; pointer-events: none; }
  .pb-layer { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
  .pb-layer path { fill: none; transition: stroke-dasharray 0.5s ease, stroke-dashoffset 0.5s ease; }
  .pb-layer path.pb-run, .pb-layer .pb-lamps path, .pb-layer .pb-spin path { transition: none; }

  /* Glow: on the lit part (the fill and the travel) */
  .pb-halo .pb-lit { filter: drop-shadow(0 0 4px var(--pb-color)) drop-shadow(0 0 12px var(--pb-color)); }
  /* Color: on the whole bar */
  .pb-rainbow .pb-hue { animation: pb-hue 6s linear infinite; }
  /* Rhythm: the lit part's brightness, its glow included; the track stays steady */
  .pb-breathe .pb-rhythm { animation: pb-breathe calc(3.2s / var(--pb-kr, 1)) ease-in-out infinite; }
  .pb-flicker .pb-rhythm { animation: pb-neon calc(5s / var(--pb-kr, 1)) linear infinite; }
  /* Travel: the fill is dimmed under travel in the bar's own color */
  .pb-dim .pb-fill { opacity: 0.4; }
  .pb-dimmer .pb-fill { opacity: 0.18; }
  .pb-run { animation: pb-run var(--pb-d) linear infinite; }
  .pb-head { filter: drop-shadow(0 0 2px #fff); }
  .pb-sheen { filter: blur(2.5px); }
  .pb-twinkle { animation: pb-twinkle 1.7s ease-in-out infinite; }
  .pb-twinkle-slow { animation-duration: 2.3s; animation-direction: reverse; }
  .pb-lamps { filter: drop-shadow(0 0 2px var(--pb-color)) drop-shadow(0 0 5px var(--pb-color)); }
  .pb-bulb { animation: pb-bulb 0.9s steps(1) infinite; }
  .pb-spin { animation: pb-spin 12s linear infinite; }
  /* While the progress is not known, the whole range breathes */
  .pb-unknown .pb-rhythm { animation: pb-breathe 2s ease-in-out infinite; }

  @keyframes pb-hue { to { filter: hue-rotate(360deg); } }
  @keyframes pb-breathe { 50% { opacity: 0.2; } }
  @keyframes pb-neon {
    0%, 30%, 33%, 36%, 38%, 70%, 72%, 100% { opacity: 1; }
    31%, 34% { opacity: 0.15; }
    37% { opacity: 0.5; }
    71% { opacity: 0.25; }
  }
  @keyframes pb-run { from { stroke-dashoffset: var(--pb-f); } to { stroke-dashoffset: var(--pb-e); } }
  @keyframes pb-twinkle { 50% { opacity: 0.4; } }
  @keyframes pb-bulb { 0% { opacity: 1; } 33.33%, 100% { opacity: 0; } }
  @keyframes pb-spin { to { transform: rotate(360deg); } }

  /* The text: placed by the controller, just inside the card's edge by the bar */
  .pb-text {
    position: absolute; left: 0; top: 0; z-index: 1; visibility: hidden; pointer-events: none;
    display: flex; align-items: center; gap: 0.35em;
    padding: 2px 5px; border-radius: 8px; border: 1px solid transparent; white-space: nowrap;
    font-family: var(--ha-font-family-body, inherit); font-size: var(--ha-font-size-xs, 10px); font-weight: 700; line-height: 1;
    color: var(--pb-text-color);
  }
  .pb-item + .pb-item::before { content: "·"; margin-inline-end: 0.35em; }
  .pb-text.pb-stack { flex-direction: column; align-items: flex-start; gap: 2px; padding: 3px 5px; border-radius: 6px; }
  .pb-text.pb-stack.pb-against-right { align-items: flex-end; }
  .pb-stack .pb-item + .pb-item::before { content: none; }
  .pb-text.placed { visibility: visible; }
  .pb-outlined {
    border-color: currentColor;
    background: color-mix(in srgb, var(--ha-card-background, var(--card-background-color, #1c1c1c)) 85%, transparent);
  }
  .pb-filled {
    background: var(--pb-text-color); border-color: var(--pb-text-color);
    color: var(--ha-card-background, var(--card-background-color, #fff));
  }
  .pb-plain { padding: 2px 0; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8); }

  @media (prefers-reduced-motion: reduce) {
    .pb, .pb * { animation: none !important; transition: none !important; }
    .pb-run, .pb-lamps, .pb-spin { display: none; }
  }
`;
