import { expect, test } from "bun:test";
import { SLOPE } from "../../player/state.ts";
import { heightAt, HILL } from "../../world/terrain.ts";
import { aroundHill } from "./way.ts";

type XZ = { x: number; z: number };
const BAKERY = { x: 3.2, z: -8.4 }, SPAWN = { x: -1.5, z: -3 };

/** The steepest rise a beaver walking straight from a to b meets, as rise over run. */
const steepestRise = (a: XZ, b: XZ) => {
  const len = Math.hypot(b.x - a.x, b.z - a.z), step = 0.25;
  let worst = 0;
  for (let s = 0; s + step <= len; s += step) {
    const at = (t: number) => heightAt(a.x + (b.x - a.x) * t / len, a.z + (b.z - a.z) * t / len);
    worst = Math.max(worst, (at(s + step) - at(s)) / step);
  }
  return worst;
};
const walkable = Math.tan(SLOPE) * 0.8;

test("from the hill's steep side to beyond the hill, straight on would climb ground too steep to walk", () => {
  // Where the tour's beaver picked up a stick and then stuck on its way to the bakery.
  expect(steepestRise({ x: -10.7, z: -5.4 }, BAKERY)).toBeGreaterThan(walkable);
});

test("from round the hill to the clearing, straight on where that is walkable, else round the hill, each leg walkable", () => {
  expect(aroundHill({ x: -10.7, z: -5.4 }, BAKERY)).toBeDefined();
  for (const from of [{ x: -10.7, z: -5.4 }, { x: -10.5, z: -8.5 }, { x: -7, z: -10.6 }, { x: -11.5, z: -4 }]) {
    for (const to of [BAKERY, SPAWN, { x: 0, z: 0 }, { x: -0.8, z: 4.8 }]) {
      const via = aroundHill(from, to);
      if (!via) expect(steepestRise(from, to)).toBeLessThan(walkable);
      else {
        expect(steepestRise(from, via)).toBeLessThan(walkable);
        expect(steepestRise(via, to)).toBeLessThan(walkable);
      }
    }
  }
});

test("a way that does not climb the steep side goes straight", () => {
  expect(aroundHill(SPAWN, BAKERY)).toBeUndefined();
  expect(aroundHill({ x: -4, z: -3 }, { x: -8, z: -7 })).toBeUndefined(); // up the gentle side to the top
  expect(aroundHill({ x: HILL.x, z: HILL.z }, { x: -12, z: -10 })).toBeUndefined(); // down the steep side
  expect(aroundHill({ x: -10.7, z: -5.4 }, { x: -14, z: -9 })).toBeUndefined(); // along the foot, away from the hill
});
