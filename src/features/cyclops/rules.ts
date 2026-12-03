// The Cyclops's rules as plain numbers, apart from how it is drawn, so they can be tested without a scene: when it
// rises out of the pond's deep basin, how long it watches the canoe, when it blinks and sinks, and the day's flag.
//
//   let c = asleep()                                           a visit: down in the basin, not risen yet today
//   ({ state: c, events } = stepCyclops(c, dt, seen))         once per physics step
//   risen(c)                                                  0 … 1: how far up it is now
//
// It wakes only when the player rides the canoe over the basin (overBasin: the shape the basin is cut by), no race
// runs and it has not risen yet this clearing day. Passing the clearing's dawn clears that flag. A race starting while
// it is up sends it down at once. Nothing here is kept or sent: each player has their own, for one visit.
import { BASIN, heightAt, overBasin, WATER_LEVEL } from "../../world/terrain.ts";
// The mushrooms own how passing the clearing's dawn is told (the issue asks to reuse it): one rule for both days.
import { passedDawn } from "../mushrooms/rules.ts";

export interface XZ { x: number; z: number }
/** What the step sees of the player: riding the canoe, where the canoe (the beaver's feet) is, whether the player's
 *  race runs, the clearing's hour (undefined: no sky). */
export interface Seen { riding: boolean; canoe: XZ; racing: boolean; hour?: number }
export type Phase = "asleep" | "rising" | "watching" | "sinking";
export interface Cyclops {
  phase: Phase;
  /** s since the phase began. */
  t: number;
  /** Risen once since the last dawn (or since the visit began). */
  risenToday: boolean;
  /** Whether it has blinked while watching this time. */
  blinked: boolean;
  /** Where it stands in the basin: chosen as it wakes, beside the canoe. */
  at: XZ;
  /** The hour last seen, to tell when dawn passes. */
  hour?: number;
}
export type CyclopsEvent = { name: "cyclopsRise" } | { name: "cyclopsBlink" } | { name: "cyclopsSink" };

/** s it takes to rise, watches the canoe, and takes to sink. */
export const RISE = 3, WATCH = 5, SINK = 3;
/** s into the watching when it blinks, and how long its eye stays shut. */
export const BLINK = 3.2, SHUT = 0.25;

const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** 0 … 1: how far up it is now (1: head and shoulders over the water), eased so it never starts or stops with a jolt. */
export function risen(c: Cyclops): number {
  return c.phase === "rising" ? ease(c.t / RISE) : c.phase === "watching" ? 1 : c.phase === "sinking" ? 1 - ease(c.t / SINK) : 0;
}
/** 0 … 1: how far its eyelid is shut now: once, for SHUT s, BLINK s into the watching. */
export function shut(c: Cyclops): number {
  if (c.phase !== "watching") return 0;
  const x = (c.t - BLINK) / SHUT;
  return x <= 0 || x >= 1 ? 0 : Math.sin(x * Math.PI);
}

/** m below the full pond's level the basin's floor must lie where it stands, so it hides there. */
export const DEEP = 1.2;
/** m from the canoe it stands, about: beside it, clear of the canoe by its own shoulders' breadth. */
export const BESIDE = 3;
/** Where it may stand: the deep part of the basin, sampled every quarter metre over the terrain the basin is cut in. */
const FLOOR: readonly XZ[] = (() => {
  const out: XZ[] = [], reach = BASIN.along + 1;
  for (let x = BASIN.x - reach; x <= BASIN.x + reach; x += 0.25)
    for (let z = BASIN.z - reach; z <= BASIN.z + reach; z += 0.25)
      if (overBasin(x, z) && heightAt(x, z) < WATER_LEVEL - DEEP) out.push({ x, z });
  return out;
})();
/** Where it stands to rise beside a canoe at `canoe`: the deep spot nearest BESIDE m from it. */
export function standBeside(canoe: XZ): XZ {
  let best = { x: BASIN.x, z: BASIN.z }, off = Infinity;
  for (const p of FLOOR) {
    const o = Math.abs(Math.hypot(p.x - canoe.x, p.z - canoe.z) - BESIDE);
    if (o < off) { off = o; best = p; }
  }
  return { ...best };
}

export const asleep = (): Cyclops => ({ phase: "asleep", t: 0, risenToday: false, blinked: false, at: { x: BASIN.x, z: BASIN.z } });

export function stepCyclops(c: Cyclops, dt: number, seen: Seen): { state: Cyclops; events: CyclopsEvent[] } {
  const events: CyclopsEvent[] = [];
  let s: Cyclops = { ...c, t: c.t + dt, hour: seen.hour };
  if (c.hour !== undefined && seen.hour !== undefined && passedDawn(c.hour, seen.hour)) s.risenToday = false;
  if (s.phase === "asleep" && seen.riding && !seen.racing && !s.risenToday && overBasin(seen.canoe.x, seen.canoe.z)) {
    s = { ...s, phase: "rising", t: 0, risenToday: true, blinked: false, at: standBeside(seen.canoe) };
    events.push({ name: "cyclopsRise" });
  }
  else if (seen.racing && (s.phase === "rising" || s.phase === "watching")) {
    // Down at once, from as high as it is now.
    s = { ...s, phase: "sinking", t: s.phase === "rising" ? SINK * Math.max(0, 1 - s.t / RISE) : 0 };
    events.push({ name: "cyclopsSink" });
  } else if (s.phase === "rising" && s.t >= RISE) s = { ...s, phase: "watching", t: s.t - RISE };
  else if (s.phase === "watching") {
    if (!s.blinked && s.t >= BLINK) { s = { ...s, blinked: true }; events.push({ name: "cyclopsBlink" }); }
    if (s.t >= WATCH) { s = { ...s, phase: "sinking", t: s.t - WATCH }; events.push({ name: "cyclopsSink" }); }
  } else if (s.phase === "sinking" && s.t >= SINK) s = { ...s, phase: "asleep", t: 0 };
  return { state: s, events };
}
