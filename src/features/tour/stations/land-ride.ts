// A land ride played as a player does (Player.ride on land: the Hoverboard, the Motorbike): along the path from end to
// end and back, then over the meadow to a spot with a free way to the pond, and straight at the pond until it stops at
// the shore. It measures the top speed, how high the feet ride over the ground and how far along the path it went.
//
// Every ride goes where its straight way is free (way): the trading post, the workbench and the rest stand between
// the path and the pond, and the ride stops at them as it should, short of the shore. So it goes straight at the pond
// from a spot on the meadow whose way to the shore is free, and from where it stops there the next round starts on a
// free way to the path.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { SOLID } from "../../../physics.ts";
import { RADIUS } from "../../../player/index.ts";
import { PATH } from "../../../world/terrain.ts";
import type { Kit } from "../kit.ts";

const [SOUTH, NORTH] = [PATH[0], PATH[3]].map(([x, z]) => new Vector3(x, 0, z)) as [Vector3, Vector3];
/** The ends of the path, the one further from x, z first. */
const ends = ({ x, z }: { x: number; z: number }) => Math.hypot(NORTH.x - x, NORTH.z - z) > Math.hypot(SOUTH.x - x, SOUTH.z - z) ? [NORTH, SOUTH] : [SOUTH, NORTH];
/** m from the middle line a free way keeps clear of colliders: the beaver's half width and a hand. */
const WIDE = RADIUS + 0.15;
/** m out from the shore the ride straight at the pond starts: room to turn and get up to speed. */
const RUN_UP = 4;
/** m between the points a way is tried at; m over the water its ground is dry; m short of the water the ride stops. */
const STEP = 0.25, DRY = 0.02, BACK = 0.5;
/** m short of the spot the ride at the pond starts from, along the way there, that counts as there. */
const THERE = 0.4;
/** m the feet may be off the ride's height over the ground: the ground's colliders are finer than heightAt. */
export const OFF = 0.07;
/** m of the path to ride along, at least: from end to end and back, or end to end from one beside it (pathLegs). */
export const ALONG = 12;

/** What a ride measured: m along the path, m/s at most, the feet's least and most height over the ground and where it
 *  was lowest; whether it went into the water before the pond's leg. */
export interface Measured { along: number; top: number; hover: [number, number]; low: string; wet: boolean }

export const landRide = (kit: Kit, name: string) => {
  const { player, world, stage, want, frame, expect, after, pond } = kit;
  const level = () => player.waterLevel ?? -Infinity;
  /** The way from `from` straight towards `to`: its end, or undefined where a collider stands across it (at the middle
   *  line or either side, low or high over the ground: what stands fast, not what it pushes aside) or the ground under
   *  it is wet. Up to `to`; `shore`: up to the water, its end then BACK m short of it. */
  const way = (from: { x: number; z: number }, to: { x: number; z: number }, shore = false) => {
    const length = Math.hypot(to.x - from.x, to.z - from.z), d = { x: (to.x - from.x) / length, y: 0, z: (to.z - from.z) / length };
    for (let s = 0; s < length; s += STEP) {
      const x = from.x + d.x * s, z = from.z + d.z * s;
      if (world.heightAt(x, z) <= level() + DRY) return shore && s > BACK ? new Vector3(x - d.x * BACK, 0, z - d.z * BACK) : undefined;
      for (const o of [-WIDE, 0, WIDE]) for (const up of [0.15, 0.45]) {
        const at = { x: x + d.z * o, z: z - d.x * o };
        if (stage.physics.ray({ x: at.x, y: world.heightAt(at.x, at.z) + up, z: at.z }, d, STEP, SOLID)) return undefined;
      }
    }
    return shore ? undefined : new Vector3(to.x, 0, to.z);
  };
  /** The ends of the path to ride to from x, z, in turn: to the one further away and back to the other, where the way
   *  there is free; else to the nearer one, the other and back; undefined where neither way is free. */
  const pathLegs = (p: { x: number; z: number }) => {
    const [far, near] = ends(p) as [Vector3, Vector3];
    return way(p, far) ? [far, near] : way(p, near) ? [near, far, near] : undefined;
  };
  /** A spot on dry ground RUN_UP m out from the pond's shore with a free way to it from the feet and on straight to the
   *  shore, and from where the ride stops there to the path (pathLegs: where the next round starts): on the side of
   *  the path's south end, else the nearest turned from there. */
  const approach = (p: { x: number; z: number; radius: number }) => {
    const toward = Math.atan2(SOUTH.x - p.x, SOUTH.z - p.z);
    for (let k = 0; k <= 36; k++) for (const sign of k ? [1, -1] : [1]) {
      const a = toward + sign * k * Math.PI / 36, out = { x: Math.sin(a), z: Math.cos(a) };
      let r = p.radius * 0.5;
      while (r < p.radius * 3 && world.heightAt(p.x + out.x * r, p.z + out.z * r) <= level()) r += 0.1;
      const at = { x: p.x + out.x * (r + RUN_UP), z: p.z + out.z * (r + RUN_UP) }, stop = way(at, p, true);
      if (stop && way(player.feet, at) && pathLegs(stop)) return new Vector3(at.x, 0, at.z);
    }
    return expect(false, `no free way from ${player.feet.x.toFixed(1)}, ${player.feet.z.toFixed(1)} to the pond's shore and back`) as never;
  };

  /** Rides along the path, over the meadow and straight at the pond until it stops at the shore. still(): whether it
   *  is still on the ride, checked every picture. */
  const ride = async (still: () => boolean): Promise<Measured> => {
    const wet = after("enterWater");
    let low = "", top = 0, hover: [number, number] = [Infinity, -Infinity], along = 0, t = 0, stopped = 0;
    const path = pathLegs(player.feet) ?? expect(false, `no free way from ${player.feet.x.toFixed(1)}, ${player.feet.z.toFixed(1)} to the path on the ${name}`) as never;
    const legs: [Vector3 | (() => Vector3) | undefined, string][] = [...path.map((end) => [end, "path"] as [Vector3, string]),
      [pond && (() => approach(pond)), "meadow"], [pond && new Vector3(pond.x, 0, pond.z), "pond"]];
    try {
      for (const [where, leg] of legs) {
        if (!where) break;
        const to = typeof where === "function" ? where() : where, from = player.feet.clone();
        want.to = to;
        for (stopped = 0; ;) {
          const was = player.feet.clone(), dt = await frame();
          t += dt;
          expect(t < 40, `rode the ${name} for 40 s, still at ${player.feet.x.toFixed(1)}, ${player.feet.z.toFixed(1)}`);
          expect(still(), `fell off the ${name} on the way`);
          const step = Math.hypot(player.feet.x - was.x, player.feet.z - was.z);
          if (leg === "path") along += step;
          if (dt > 0) top = Math.max(top, step / dt);
          const over = player.feet.y - world.heightAt(player.feet.x, player.feet.z);
          if (over < hover[0]) low = `${player.feet.x.toFixed(2)}, ${player.feet.z.toFixed(2)} at ${t.toFixed(2)} s on the ${leg}, ${player.motion.grounded ? "on" : "off"} the ground`;
          hover = [Math.min(hover[0], over), Math.max(hover[1], over)];
          stopped = step < 0.002 ? stopped + dt : 0;
          if (leg === "path" && Math.hypot(to.x - player.feet.x, to.z - player.feet.z) < 1.5) break;
          if (leg === "meadow" && (to.x - player.feet.x) * (to.x - from.x) + (to.z - player.feet.z) * (to.z - from.z) < THERE * Math.hypot(to.x - from.x, to.z - from.z)) break; // up to the spot, across the way
          if (leg === "pond" && stopped > 0.6) break; // at the shore: it stops there
        }
        if (leg !== "pond") expect(!wet(), `went into the water riding the ${name} along the ${leg}`);
      }
    } finally { want.to = undefined; }
    return { along, top, hover, low, wet: wet() };
  };

  /** At the end of the ride: stopped at the shore on dry ground, facing the water, not in it. */
  const atShore = (m: Measured) => {
    if (!pond) return;
    const ahead = { x: player.feet.x + Math.sin(player.facing), z: player.feet.z + Math.cos(player.facing) };
    expect(!m.wet && !player.afloat, `rode into the pond: the ${name} went over the water`);
    expect(world.heightAt(player.feet.x, player.feet.z) > level(), "stopped, but over the water");
    expect(world.heightAt(ahead.x, ahead.z) < level(), `stopped at ${player.feet.x.toFixed(1)}, ${player.feet.z.toFixed(1)}, not at the shore`);
  };

  return { ride, atShore };
};
