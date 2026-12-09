// The Motorbike (a viewer's wish): every beaver always has one, from its first moment. It is never bought, earned or
// found, costs nothing, needs no Level, and neither Class nor Outfit changes it; it lies nowhere in the clearing. On
// dry land with empty paws the ride input (B, a click on the pad's left stick, the touch screen's Ride) gets the
// beaver on: it is there under it, the beaver astride it (Motion.bike), and the move keys ride it over the land at
// MOTORBIKE_SPEED without stamina (Player.ride on land: up and down the ground, stopped at trees, rocks and walls and
// at the shore, never over the water). E offers and does nothing then, and there is no jump. The same input gets it
// off where it is, and the Motorbike is gone until next time. rules.ts says when it can get on; look.ts draws it.
//
//   import { create as motorbike } from "./features/motorbike/index.ts";   after hoverboard in FEATURES
//
// Nothing is kept: not a good, not on the hotbar, not saved, not sent but as Motion.bike, from which every browser
// draws a Motorbike under that beaver (net/remote.ts). Events motorbikeOn and motorbikeOff. game.motorbike: riding,
// and whether the ride input would do something now (the touch screen's Ride button).
//
// Debug, for bun shot --eval (window.motorbike): motorbike.riding · motorbike.speed (m/s at most) · motorbike.seat (m
// the feet ride over the ground) · motorbike.shown (its mesh under the player's beaver).
import type { CreateFeature } from "../../game.ts";
import type { Actor } from "../../player/index.ts";
import { MOTORBIKE_SPEED } from "../../player/state.ts";
import { HOVER, motorbikes } from "./look.ts";
import { canGetOn } from "./rules.ts";

/** m over the ground the feet are set down getting off: clear of it, they settle by themselves. */
const SET_DOWN = 0.02;

export const create: CreateFeature = (game) => {
  const { stage, world, player, events } = game;
  const mine = motorbikes(stage.scene, world.heightAt).under(player.node);
  let riding = false, held = false;
  const getsOn = () => canGetOn({
    riding: player.riding, carrying: !!player.carrying, holding: !!player.hold?.full, busy: player.motion.action !== "none",
    grounded: player.motion.grounded, afloat: player.afloat, diving: player.diving,
  });

  // While it rides, E offers and does nothing: nothing it rides past is set off.
  const before = player.actor;
  const actor: Actor = {
    begin(carrying) { return riding ? undefined : before?.begin(carrying); },
    offer(carrying) { return riding ? undefined : before?.offer?.(carrying); },
    step(dt, held) { return before?.step(dt, held); },
  };
  player.actor = actor;

  const getOn = () => {
    player.ride({ on: "land", hover: HOVER, speed: MOTORBIKE_SPEED, pose: "bike" }); // ends sitting and crawling
    riding = true;
    events.emit("motorbikeOn", { place: player.feet.clone() });
  };
  const getOff = () => {
    const { x, y, z } = player.feet;
    player.ride(undefined);
    player.teleport(x, y - HOVER + SET_DOWN, z, player.facing); // down onto the ground under it, where it is
    riding = false;
    events.emit("motorbikeOff", { place: player.feet.clone() });
  };

  const state = { get riding() { return riding; }, get can() { return riding || getsOn(); } };
  game.motorbike = state;
  Object.assign(window, {
    motorbike: {
      get riding() { return riding; },
      /** m/s it rides at, at most. */
      speed: MOTORBIKE_SPEED,
      /** m the feet ride over the ground, on the pegs. */
      seat: HOVER,
      get shown() { return mine.shown; },
    },
  });

  return {
    step() {
      if (riding && !player.riding) riding = false; // the ride ended some other way (a teleport): off, and gone
      // The moment the ride input goes down, once per press; read per step, so a tap shorter than a picture counts.
      const down = !!player.input.ride, pressed = down && !held;
      held = down;
      if (!pressed) return;
      if (riding) getOff();
      else if (getsOn()) getOn();
    },
    update() { mine.update(player.motion); },
  };
};
