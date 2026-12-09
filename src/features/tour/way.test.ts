// Tests for the tour's way round the hill (way.ts) on the real terrain. Run: bun test src/features/tour/way.test.ts
import { expect, test } from "bun:test";
import { STAND } from "../bakery/place.ts";
import { SPAWN } from "../../world/place.ts";
import { HILL } from "../../world/terrain.ts";
import { aroundHill, STEEP_FOOT as FOOT, steepest, WALKABLE } from "./way.ts";

const rise = (a: { x: number; z: number }, b: { x: number; z: number }) => steepest(a, b).rise;

test("from the hill's steep side to beyond the hill, straight on would climb ground too steep to walk", () => {
  expect(rise(FOOT, STAND)).toBeGreaterThan(WALKABLE);
});

test("from round the hill to the clearing, straight on where that is walkable, else round the hill, each leg walkable", () => {
  expect(aroundHill(FOOT, STAND)).toBeDefined();
  for (const from of [FOOT, { x: -10.5, z: -8.5 }, { x: -7, z: -10.6 }, { x: -11.5, z: -4 }]) {
    for (const to of [STAND, SPAWN, { x: 0, z: 0 }, { x: -0.8, z: 4.8 }]) {
      const via = aroundHill(from, to);
      if (!via) expect(rise(from, to)).toBeLessThan(WALKABLE);
      else {
        expect(rise(from, via)).toBeLessThan(WALKABLE);
        expect(rise(via, to)).toBeLessThan(WALKABLE);
      }
    }
  }
});

test("a way that does not climb the steep side goes straight", () => {
  expect(aroundHill(SPAWN, STAND)).toBeUndefined();
  expect(aroundHill({ x: -4, z: -3 }, { x: -8, z: -7 })).toBeUndefined(); // up the gentle side to the top
  expect(aroundHill({ x: HILL.x, z: HILL.z }, { x: -12, z: -10 })).toBeUndefined(); // down the steep side
  expect(aroundHill(FOOT, { x: -14, z: -9 })).toBeUndefined(); // along the foot, away from the hill
});
