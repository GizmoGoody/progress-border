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
  .pb-layer path.pb-run, .pb-layer path.pb-dashes { transition: none; }

  /* Effects on the fill */
  .pb-glow .pb-fill { filter: drop-shadow(0 0 4px var(--pb-color)) drop-shadow(0 0 8px var(--pb-color)); }
  .pb-pulse .pb-fill { animation: pb-pulse 2s ease-in-out infinite; }
  .pb-breathe .pb-fill { animation: pb-breathe 3s ease-in-out infinite; }
  .pb-flicker .pb-fill { animation: pb-flicker 4s linear infinite; }
  .pb-rainbow .pb-fill { animation: pb-hue 6s linear infinite; }
  .pb-chase .pb-fill { opacity: 0.3; }
  .pb-comet .pb-fill { opacity: 0.45; }
  .pb-run { animation: pb-run 2.5s linear infinite; }
  .pb-dashes { animation: pb-chase 1s linear infinite; }
  /* While the progress is not known, the whole range pulses */
  .pb-unknown .pb-fill { animation: pb-breathe 2s ease-in-out infinite; }

  @keyframes pb-pulse {
    0%, 100% { filter: drop-shadow(0 0 1px var(--pb-color)); }
    50% { filter: drop-shadow(0 0 6px var(--pb-color)) drop-shadow(0 0 10px var(--pb-color)); }
  }
  @keyframes pb-breathe { 50% { opacity: 0.25; } }
  @keyframes pb-flicker {
    0%, 19%, 21%, 23%, 25%, 54%, 56%, 100% { opacity: 1; }
    20%, 24%, 55% { opacity: 0.3; }
  }
  @keyframes pb-hue { to { filter: hue-rotate(360deg); } }
  @keyframes pb-run { from { stroke-dashoffset: var(--pb-run-from); } to { stroke-dashoffset: var(--pb-run-to); } }
  @keyframes pb-chase { to { stroke-dashoffset: var(--pb-chase-step); } }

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
    .pb-layer, .pb-layer path { animation: none !important; transition: none !important; }
    .pb-run, .pb-chase path.pb-dashes { display: none; }
  }
`;
