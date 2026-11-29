// The coin counter on the HUD: a copper coin and the coins in the backpack, beside the hotbar (style.ts layout.coins).
// Hidden until the player has had a first coin, shown from then on, also at none.
//
//   const counter = createCoinCounter(stage);
//   counter.show(3);            each frame; undefined: never had a coin (hidden); redrawn only on a change
//
// The count is the HUD text "coins-count" ("3"), for the tour.
import { Control } from "@babylonjs/gui/2D/controls/control.js";
import { Image } from "@babylonjs/gui/2D/controls/image.js";
import type { TextBlock } from "@babylonjs/gui/2D/controls/textBlock.js";
import type { Stage } from "../../engine.ts";
import { box, hudLayout, onViewport, Overlay } from "../hud/overlay.ts";
import { FONT, PANEL, PAPER } from "../hud/style.ts";
import { barCorner } from "./hotbar.ts";

// A small copper coin stamped with a beaver's broad tail, its rim a darker copper.
const COIN = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24">' +
  '<circle cx="12" cy="12" r="10" fill="#C8763A" stroke="#7E4420" stroke-width="1.6"/>' +
  '<circle cx="12" cy="12" r="7" fill="none" stroke="#E9A66A" stroke-width="1"/>' +
  '<ellipse cx="12" cy="13.6" rx="2.6" ry="3.6" fill="#7E4420"/><path d="M12 10.2V7.2" stroke="#7E4420" stroke-width="1.6" stroke-linecap="round"/>' +
  '<path d="M10.6 12.4h2.8M10.6 14.6h2.8" stroke="#C8763A" stroke-width="0.7"/></svg>');

export function createCoinCounter(stage: Stage) {
  const overlay = new Overlay(stage, "coins");
  let count: TextBlock | undefined, coins: number | undefined, drawn: number | undefined = -1;

  onViewport(stage, () => {
    overlay.clear();
    const l = hudLayout(stage), at = l.coins, k = l.slot / 64;
    overlay.rect("coins-panel", at, PANEL, barCorner(l.slot));
    const side = Math.round(at.h * 0.48), inset = Math.round((at.h - side) / 2);
    const icon = overlay.put(new Image("coins-icon", COIN), box(at.x + Math.round(inset * 0.6), at.y + inset, side, side));
    icon.stretch = Image.STRETCH_UNIFORM;
    const x = at.x + Math.round(inset * 0.6) + side + Math.round(4 * k), size = Math.max(11, Math.round(17 * k));
    count = overlay.text("coins-count", String(coins ?? 0), box(x, at.y, at.x + at.w - x - Math.round(inset * 0.5), at.h), size, "left");
    count.fontFamily = FONT; count.fontWeight = "900"; count.color = PAPER;
    count.textHorizontalAlignment = Control.HORIZONTAL_ALIGNMENT_CENTER;
    drawn = -1;
  });

  return {
    /** The coins in the backpack; undefined: the player never had one, nothing is shown. */
    show(now: number | undefined) {
      overlay.show(now !== undefined && !stage.paused && !document.body.classList.contains("photo"));
      if (now === drawn) return;
      drawn = coins = now;
      if (count) count.text = String(now ?? 0);
    },
  };
}
