// Where the Plane is parked, where it flies and where the beaver climbs out: on the clearing as it is.
import { expect, test } from "bun:test";
import { heightAt, pathAt, POND, SITE, WATER_LEVEL } from "../../world/terrain.ts";
import { placeAll, SPAWN } from "../../world/place.ts";
import { POND_RISE } from "../build/rules.ts";
import { SHOP } from "../shop/place.ts";
import { POST } from "../trade/place.ts";
import { HUT } from "../bakery/place.ts";
import { BOARD } from "../top-ten/place.ts";
import { BENCH } from "../workbench/place.ts";
import { POLE } from "../flag/state.ts";
import { FIRE } from "../mrs-beaver/reading.ts";
import { HOME } from "../mrs-beaver/rules.ts";
import { TRAMPOLINE } from "../trampoline/rules.ts";
import { CRUISE, LOOP, SIZE, TALLEST_TREE, climbOut, flight, near, parkedPlace } from "./place.ts";

const LOW = WATER_LEVEL - POND_RISE, FULL = WATER_LEVEL;
const park = parkedPlace(SPAWN, heightAt, FULL);
const fixes = (level: number, dt = 0.02) => {
  const fl = flight(park, heightAt, level), all = [];
  for (let t = 0; t <= fl.duration + 1e-9; t += dt) all.push({ t, ...fl.at(t) });
  return { fl, all };
};

test("parked on dry, flat meadow off the path and out of the pond, a short walk from the spawn", () => {
  expect(Math.hypot(park.x - SPAWN.x, park.z - SPAWN.z)).toBeLessThan(25);
  const f = { x: Math.sin(park.heading), z: Math.cos(park.heading) };
  const heights: number[] = [];
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { // nose to tail, wing tip to wing tip
    const x = park.x + f.x * a * SIZE.length / 2 + f.z * b * SIZE.span / 2, z = park.z + f.z * a * SIZE.length / 2 - f.x * b * SIZE.span / 2;
    heights.push(heightAt(x, z));
    expect(pathAt(x, z)).toBeLessThan(0.05);
  }
  expect(Math.min(...heights)).toBeGreaterThan(FULL + 0.03);
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.15);
  expect(Math.hypot(park.x - POND.x, park.z - POND.z)).toBeGreaterThan(POND.radius + SIZE.span);
  expect(Math.hypot(park.x - TRAMPOLINE.x, park.z - TRAMPOLINE.z)).toBeGreaterThan(4);
});

test("the flight starts and stops on the parked spot, facing as parked, in about 20 s", () => {
  for (const level of [LOW, FULL]) {
    const { fl, all } = fixes(level), first = all[0]!, last = fl.at(fl.duration);
    expect(fl.duration).toBeGreaterThan(17);
    expect(fl.duration).toBeLessThan(23);
    for (const p of [first, last]) {
      expect(Math.hypot(p.x - park.x, p.z - park.z)).toBeLessThan(0.01);
      expect(p.y - heightAt(park.x, park.z)).toBeCloseTo(SIZE.seat, 2);
      expect(Math.abs(Math.sin(p.heading - park.heading))).toBeLessThan(0.01);
      expect(Math.cos(p.heading - park.heading)).toBeGreaterThan(0.99);
    }
  }
});

test("it climbs to cruise height, over the tallest tree with room to spare, and holds it round the loop", () => {
  expect(CRUISE).toBeGreaterThan(TALLEST_TREE + 4);
  const { fl, all } = fixes(FULL), cruise = heightAt(park.x, park.z) + SIZE.seat + CRUISE;
  expect(fl.cruise).toBeCloseTo(cruise, 6);
  const high = all.filter((p) => p.y > cruise - 0.01);
  expect(high.length * 0.02).toBeGreaterThan(8); // most of the flight up there
  for (const p of high) expect(Math.hypot(p.x, p.z)).toBeLessThan(LOOP + 3); // round the loop
  expect(Math.max(...all.map((p) => p.y))).toBeLessThan(cruise + 0.01);
});

test("every point stays inside the bank and over the ground and the water", () => {
  for (const level of [LOW, FULL]) for (const p of fixes(level).all) {
    expect(Math.hypot(p.x, p.z) + SIZE.span / 2).toBeLessThan(25);
    expect(p.y - Math.max(heightAt(p.x, p.z), level)).toBeGreaterThan(SIZE.seat - 0.01);
    if (p.airborne === 0) expect(heightAt(p.x, p.z)).toBeGreaterThan(FULL); // on its wheels only on dry land
  }
});

test("it turns smoothly: no jump in heading, bank or height between two steps", () => {
  const { all } = fixes(FULL, 1 / 60);
  for (let i = 1; i < all.length; i++) {
    const a = all[i - 1]!, b = all[i]!;
    expect(Math.abs(Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)))).toBeLessThan(0.06);
    expect(Math.abs(b.bank - a.bank)).toBeLessThan(0.03);
    expect(Math.abs(b.y - a.y)).toBeLessThan(0.25);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.25);
  }
});

// What stands in the clearing, as a dome over its foot: m from the middle it reaches out to, m high. The trees' models
// (assets/props.glb, measured in the game): the furthest a crown reaches from the trunk and the top, per variant.
const TREE = [[4.68, 7.74], [2.14, 9.06], [1.95, 10.84], [3.99, 11.86]] as const;
function things() {
  const layout = placeAll(), all: { x: number; z: number; r: number; h: number }[] = [];
  for (const t of layout.tree) { const [r, h] = TREE[t.variant % 4]!; all.push({ x: t.x, z: t.z, r: r * t.scale + 0.3, h: h * t.scale + 0.5 }); }
  for (const t of [...layout.stump, ...layout.rock]) all.push({ x: t.x, z: t.z, r: 0.7 * t.scale, h: 1 });
  for (const t of layout.log) all.push({ x: t.x, z: t.z, r: 1.4, h: 1 });
  const at = (p: { x: number; z: number }, r: number, h: number) => all.push({ x: p.x, z: p.z, r, h });
  at(SHOP, 3.5, 5.5); at(POST, 1.4, 2.5); at(HUT, 1.6, 3); at(BOARD, 0.9, 2.2); at(BENCH, 0.8, 1.8); at(POLE, 0.4, 2.6);
  at(FIRE, 0.8, 1.2); at(HOME, 1.2, 1.5); at(TRAMPOLINE, 1.2, 1); at(SITE, 2.2, 1.8);
  return all;
}

test("it touches nothing on its way: every tree, rock and building passes under it, wing tip and wheels", () => {
  const all = things(), wing = SIZE.span / 2 + 0.1;
  for (const level of [LOW, FULL]) for (const p of fixes(level, 0.05).all) for (const o of all) {
    const g = heightAt(o.x, o.z), e = Math.max(0, Math.hypot(o.x - p.x, o.z - p.z) - wing) / o.r;
    if (e < 1) expect(p.y - SIZE.seat - (g + o.h * Math.sqrt(1 - e * e))).toBeGreaterThan(1);
  }
});

test("the beaver climbs in from beside the cockpit, not from far off", () => {
  const f = { x: Math.sin(park.heading), z: Math.cos(park.heading) };
  expect(near({ x: park.x + f.z * 0.9, z: park.z - f.x * 0.9 }, park)).toBe(true);
  expect(near({ x: park.x - f.z * 0.9, z: park.z + f.x * 0.9 }, park)).toBe(true);
  expect(near({ x: park.x + f.z * 2, z: park.z - f.x * 2 }, park)).toBe(false);
  expect(near({ x: park.x + f.x * 3, z: park.z + f.z * 3 }, park)).toBe(false);
});

test("climbing out it stands beside the cockpit on dry ground, on the side the player looks to when there is room", () => {
  const f = { x: Math.sin(park.heading), z: Math.cos(park.heading) }, left = park.heading + Math.PI / 2, right = park.heading - Math.PI / 2;
  const toLeft = climbOut(park, left, heightAt, FULL), toRight = climbOut(park, right, heightAt, FULL);
  for (const [out, way] of [[toLeft, left], [toRight, right]] as const) {
    const d = Math.hypot(out.x - park.x, out.z - park.z);
    expect(d).toBeGreaterThan(SIZE.width / 2 + 0.3);
    expect(d).toBeLessThan(2);
    expect((out.x - park.x) * Math.sin(way) + (out.z - park.z) * Math.cos(way)).toBeGreaterThan(0);
    expect(Math.abs((out.x - park.x) * f.x + (out.z - park.z) * f.z)).toBeLessThan(0.01); // beside the cockpit
    expect(heightAt(out.x, out.z)).toBeGreaterThan(FULL);
  }
  const blocked = climbOut(park, left, heightAt, FULL, (x, z) => (x - park.x) * Math.sin(left) + (z - park.z) * Math.cos(left) < 0);
  expect((blocked.x - park.x) * Math.sin(left) + (blocked.z - park.z) * Math.cos(left)).toBeLessThan(0); // no room: the other side
});
