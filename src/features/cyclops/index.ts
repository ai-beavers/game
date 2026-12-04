// The Cyclops (a viewer's wish): a giant one-eyed creature, mossy and hung with pondweed, that lies hidden in the
// pond's deep basin. Once a clearing day, the first time the player's canoe passes over the basin, it rises slowly
// beside it, water streaming off, until its head and shoulders tower about 4 m over the water; it turns its eye on the
// canoe and follows it, blinks once and sinks back, with a big splash as it rises and as it sinks. It never touches
// the beaver or the canoe (no collider) and stays down while a race runs. rules.ts holds the rules, look.ts the shape.
//
//   import { create as cyclops } from "./features/cyclops/index.ts";   after canoe and race in FEATURES
//
// Each player's own (docs/adr/0003): never sent, never saved; a reload starts it asleep. No HUD, no marker. Events
// cyclopsRise, cyclopsBlink, cyclopsSink { place } (the audio feature splashes for rise and sink).
//
// Debug, for bun shot --eval and the tour (window.cyclops): .state (asleep, rising, watching, sinking) · .risenToday
// · .basin (a point over the basin a canoe can paddle to) · .dawn() (clears today's flag) · .looking (the eye faces
// the canoe now, within LOOKING) · .shown (drawn at all) · .risen (0 … 1) · .at (where it stands).
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { CreateFeature } from "../../game.ts";
import { BASIN } from "../../world/terrain.ts";
import { fxOf } from "../fx/index.ts";
import { buildCyclops, TOP } from "./look.ts";
import { asleep, risen, shut, stepCyclops, type Cyclops } from "./rules.ts";

/** m it is sunk under the water line when asleep: its head's top a little under the surface. */
const SUNK = TOP + 0.6;
/** rad: how far the eye may point off the canoe and still count as looking at it. */
const LOOKING = 0.3;
/** rad/s the head and the body turn towards the canoe at most; rad the head turns at most off the body. */
const HEAD_TURN = 1.6, BODY_TURN = 0.35, NECK = 1.1;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const towards = (from: number, to: number, most: number) => from + Math.max(-most, Math.min(most, wrap(to - from)));

export const create: CreateFeature = (game) => {
  const { stage, world, player, events } = game;
  if (!world.pond) return {};
  const level = () => world.waterLevel; // live: the pond rises with the dam
  const look = buildCyclops(stage);

  let state: Cyclops = asleep(), riding = false, racing = false;
  events.on("canoeIn", () => { riding = true; });
  events.on("canoeOut", () => { riding = false; });
  events.on("raceStart", () => { racing = true; });
  events.on("raceFinish", () => { racing = false; });
  events.on("raceAbandon", () => { racing = false; });

  let body = 0, head = 0, time = 0, streaming = 0, under = true;
  const to = () => Math.atan2(player.feet.x - state.at.x, player.feet.z - state.at.z); // from it to the canoe
  const water = () => new Vector3(state.at.x, level(), state.at.z);
  const looking = () => state.phase !== "asleep" && Math.abs(wrap(body + head - to())) < LOOKING;
  /** A splash where it breaks the water: one big in the middle, smaller round its waist. */
  const splash = (size: number) => {
    const fx = fxOf(stage.scene), at = water();
    if (!fx) return;
    fx.splash(at, size);
    for (let k = 0; k < 5; k++) {
      const a = body + k * 1.26 + Math.random() * 0.5;
      fx.splash(at.add(new Vector3(Math.sin(a) * 1.05, 0, Math.cos(a) * 0.8)), size * 0.45);
    }
    fx.ring(at, size * 2.5);
  };

  Object.assign(window, {
    cyclops: {
      get state() { return state.phase; },
      get risenToday() { return state.risenToday; },
      basin: { x: BASIN.x, z: BASIN.z },
      dawn() { state = { ...state, risenToday: false }; },
      get looking() { return looking(); },
      get shown() { return look.shown; },
      get risen() { return risen(state); },
      get at() { return { ...state.at }; },
    },
  });

  return {
    step(dt) {
      const r = stepCyclops(state, dt, { riding: riding && player.riding, canoe: player.feet, racing, hour: game.sky?.hour });
      state = r.state;
      for (const e of r.events) {
        if (e.name === "cyclopsRise") {
          // Up beside the canoe, turned a little away from it: its eye comes round onto it as it rises.
          const side = Math.random() < 0.5 ? -1 : 1;
          body = to() + side * 0.7; head = -side * 0.3; under = false; streaming = 0;
          look.show(true);
          splash(2.2);
        } else if (e.name === "cyclopsSink") splash(1.4);
        events.emit(e.name, { place: water() });
      }
    },
    update(dt) {
      const step = stage.paused ? 0 : dt;
      time += step;
      if (state.phase === "asleep") { if (look.shown) look.show(false); return; }
      // The eye follows the canoe: the head turns quickly (as far as the neck lets it), the body slowly after it.
      const aim = to();
      body = towards(body, aim, BODY_TURN * step);
      head = Math.max(-NECK, Math.min(NECK, towards(head, wrap(aim - body), HEAD_TURN * step)));
      const up = risen(state), still = state.phase === "watching" ? 1 : up;
      look.place(state.at.x, level() - SUNK * (1 - up) + 0.04 * Math.sin(time * 1.3) * still, state.at.z, body);
      look.lean(0.04 * Math.sin(time * 0.7) * still, 0.03 * Math.sin(time * 0.53 + 1) * still);
      look.turn(head);
      look.lid(shut(state));
      // Water streaming off it as it comes up and just after; the last of it slapping shut over its head as it sinks.
      const fx = fxOf(stage.scene);
      if (fx && (state.phase === "rising" || state.phase === "watching" && state.t < 1.5)) {
        streaming += step;
        for (; streaming > 0.14; streaming -= 0.14) {
          const a = Math.random() * Math.PI * 2;
          fx.splash(water().add(new Vector3(Math.sin(a) * 1.1, 0, Math.cos(a) * 0.85)), 0.35 + Math.random() * 0.3);
        }
      }
      if (state.phase === "sinking" && up < 0.12 && !under) { under = true; splash(2); }
    },
  };
};
