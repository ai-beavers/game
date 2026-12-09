// The tour's beaver walks straight at what it goes for. One thing in the clearing it cannot walk straight over: the
// hill (world/terrain.ts: HILL). Only its side facing the clearing is gentle; its flanks and the side facing the bank
// are too steep to walk up (player/state.ts: SLOPE). A stick may roll down there from a tree on the hill, and from
// there the way to the bakery or the dam leads straight up it.
//
//   aroundHill(from, to)   where to walk first so the way from `from` to `to` climbs nothing too steep, round the
//                          hill; undefined: straight on is fine (or the steep ground in the way is not the hill's)
//   steepest(a, b)         the steepest rise on the straight way from a to b (rise over run), and where it is
//   WALKABLE               the steepest rise the tour's beaver walks up
//   STEEP_FOOT             a place at the foot of the hill's steep side, where a stick lay and the beaver stuck
//
// shortcut: only the hill is walked round; other ground too steep (the rim, the bank) is still walked straight at, as
// before. Upgrade to a path search over the terrain when another such place keeps the beaver stuck.
import { SLOPE } from "../../player/state.ts";
import { heightAt, HILL, hillHeight } from "../../world/terrain.ts";

type XZ = { x: number; z: number };

const STEP = 0.25; // m between the heights compared along a way
export const WALKABLE = Math.tan(SLOPE) * 0.8; // rise over run: what the beaver walks up with room to spare
/** m: where the tour's beaver picked up a stick that rolled down the steep side, and then stuck on its way to the bakery. */
export const STEEP_FOOT: XZ = { x: -10.7, z: -5.4 };
const RINGS = [5, 6, 7, 8.5, 10], TURNS = 36; // m from the hill's top, and points on each ring, where a detour may turn

/** The steepest rise on the straight way from a to b, as rise over run, and where it is. */
export const steepest = (a: XZ, b: XZ) => {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  let rise = 0, at = a;
  for (let s = 0; s + STEP <= len; s += STEP) {
    const p = (t: number) => ({ x: a.x + (b.x - a.x) * t / len, z: a.z + (b.z - a.z) * t / len });
    const p0 = p(s), p1 = p(s + STEP), r = (heightAt(p1.x, p1.z) - heightAt(p0.x, p0.z)) / STEP;
    if (r > rise) { rise = r; at = p0; }
  }
  return { rise, at };
};

/** Where to walk first so a beaver at `from` gets to `to` without walking up the hill's steep ground: the turn on a
 *  ring round the hill that makes the shortest way of two walkable straight legs. Undefined when straight on climbs
 *  nothing too steep, when what is too steep is not the hill, or when no such turn is found. */
export const aroundHill = (from: XZ, to: XZ): XZ | undefined => {
  const straight = steepest(from, to);
  if (straight.rise <= WALKABLE || hillHeight(straight.at.x, straight.at.z) < 0.05) return undefined;
  let best: XZ | undefined, shortest = Infinity;
  for (const r of RINGS) {
    for (let k = 0; k < TURNS; k++) {
      const a = k / TURNS * 2 * Math.PI, via = { x: HILL.x + Math.cos(a) * r, z: HILL.z + Math.sin(a) * r };
      const len = Math.hypot(via.x - from.x, via.z - from.z) + Math.hypot(to.x - via.x, to.z - via.z);
      if (len < shortest && steepest(from, via).rise <= WALKABLE && steepest(via, to).rise <= WALKABLE) { best = via; shortest = len; }
    }
  }
  return best;
};
