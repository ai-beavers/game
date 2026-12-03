// Tests for where the Organizers board stands: on dry flat ground near the spawn, its face towards the path, clear of
// every leg of the worn path, the ways from the spawn to the dam and to the trading post's spots, the Hoverboard, the
// Plane, the trampoline, the Campfire and Mrs. Beaver's spots, the other boards and everything the world placed.
// Run: bun test src/features/organizers
import { expect, test } from "bun:test";
import { heightAt, pathAt, PATH, POND, SITE, WATER_LEVEL } from "../../world/terrain.ts";
import { placeAll, SPAWN } from "../../world/place.ts";
import { homePlace, PLANK } from "../hoverboard/place.ts";
import { parkedPlace, SIZE } from "../plane/place.ts";
import { TRAMPOLINE } from "../trampoline/rules.ts";
import { CAMPFIRE, FIRE, SEAT } from "../mrs-beaver/reading.ts";
import { HIDING, HOME, wayHome } from "../mrs-beaver/rules.ts";
import { footprint as tradingPost, standAt, FRONT as POST_FRONT } from "../trade/place.ts";
import { footprint as topTen } from "../top-ten/place.ts";
import { footprint as bench } from "../workbench/place.ts";
import { footprint as bulb } from "../lightbulb/place.ts";
import { BOARD, footprint, FRONT, READ_AT } from "./place.ts";

type Circle = { x: number; z: number; r: number };
type Point = { x: number; z: number };
const apart = (a: Circle, b: Circle) => Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;
const offWay = (c: Circle, a: Point, b: Point) => {
  let least = Infinity;
  for (let t = 0; t <= 1; t += 0.01) least = Math.min(least, apart(c, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, r: 0 }));
  return least;
};
const board = footprint();
const nearest = (o: Circle) => Math.min(...board.map((b) => apart(b, o)));
const nearestWay = (a: Point, b: Point) => Math.min(...board.map((c) => offWay(c, a, b)));
const towards = (p: Point) => {
  const dx = p.x - BOARD.x, dz = p.z - BOARD.z, l = Math.hypot(dx, dz);
  return (dx * FRONT.x + dz * FRONT.z) / l;
};
const leg = (k: number) => [{ x: PATH[k - 1]![0], z: PATH[k - 1]![1] }, { x: PATH[k]![0], z: PATH[k]![1] }] as const;
// Where a beaver stands to build the dam (as the tour kit and the Top-ten board's tests take it).
const across = (() => { const dx = POND.x - SITE.x, dz = POND.z - SITE.z, l = Math.hypot(dx, dz); return { x: dx / l, z: dz / l }; })();
const builder = { x: SITE.x + across.x * (1.1 - 1.25), z: SITE.z + across.z * (1.1 - 1.25) };

test("it stands on dry flat ground near the spawn, between the spawn and the building site", () => {
  for (const b of board) expect(heightAt(b.x, b.z)).toBeGreaterThan(WATER_LEVEL + 0.1);
  const heights = board.map((b) => heightAt(b.x, b.z));
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.1);
  expect(Math.hypot(BOARD.x - SPAWN.x, BOARD.z - SPAWN.z)).toBeLessThan(4);
  expect(BOARD.z).toBeGreaterThan(SPAWN.z);
  expect(BOARD.z).toBeLessThan(SITE.z);
});

test("its face looks towards the path, and the reading spot is on the path", () => {
  // The path's middle line nearest the board, and the path a few steps on from there.
  let near = { x: 0, z: 0 }, least = Infinity;
  for (let k = 1; k < PATH.length; k++) for (let t = 0; t <= 1; t += 0.01) {
    const [a, b] = leg(k), p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, d = Math.hypot(p.x - BOARD.x, p.z - BOARD.z);
    if (d < least) { least = d; near = p; }
  }
  expect(towards(near), "the path where it passes the board").toBeGreaterThan(0.6);
  for (const dz of [1.5, 3]) expect(towards({ x: near.x, z: near.z + dz }), `the path ${dz} m on towards the building site`).toBeGreaterThan(0.8);
  const read = { x: BOARD.x + FRONT.x * READ_AT, z: BOARD.z + FRONT.z * READ_AT };
  expect(pathAt(read.x, read.z)).toBeGreaterThan(0.5);
  expect(towards(SPAWN), "seen from the spawn, not from behind").toBeGreaterThan(0);
});

test("it keeps clear of every leg of the worn path and the ways from the spawn", () => {
  for (let k = 1; k < PATH.length; k++) expect(nearestWay(...leg(k)), `the path's leg ${k}`).toBeGreaterThan(0.55);
  expect(nearestWay(SPAWN, builder), "the way from the spawn to the dam").toBeGreaterThan(0.4);
  for (const i of [0, 1, 2]) {
    const stand = standAt(i), approach = { x: stand.x + POST_FRONT.x * 1.4, z: stand.z + POST_FRONT.z * 1.4 };
    expect(nearestWay(SPAWN, approach), `the way to the trading post's spot ${i}`).toBeGreaterThan(0.6);
  }
});

test("it keeps clear of the Hoverboard, the Plane, the trampoline and the other boards", () => {
  const hover = homePlace(SPAWN, pathAt, heightAt, WATER_LEVEL);
  expect(nearest({ x: hover.x, z: hover.z, r: PLANK.length / 2 }), "the Hoverboard").toBeGreaterThan(0.7);
  const plane = parkedPlace(SPAWN, heightAt, WATER_LEVEL);
  expect(nearest({ x: plane.x, z: plane.z, r: SIZE.span / 2 }), "the Plane").toBeGreaterThan(3);
  expect(nearest({ x: TRAMPOLINE.x, z: TRAMPOLINE.z, r: TRAMPOLINE.radius + 0.5 }), "the trampoline").toBeGreaterThan(3);
  for (const p of [...tradingPost(), ...topTen(), ...bench(), ...bulb()]) expect(nearest(p)).toBeGreaterThan(1);
});

test("it keeps clear of the Campfire, Mrs. Beaver's spots and her ways home", () => {
  expect(nearest({ ...FIRE, r: CAMPFIRE.solid })).toBeGreaterThan(1);
  expect(nearest({ ...SEAT, r: 0.4 })).toBeGreaterThan(1);
  expect(nearest({ ...HOME, r: 0.5 })).toBeGreaterThan(1);
  HIDING.forEach((h, i) => {
    const way = [h, ...wayHome(i)];
    for (let k = 1; k < way.length; k++) expect(nearestWay(way[k - 1]!, way[k]!), `her way from hiding place ${i}`).toBeGreaterThan(0.5);
  });
});

test("it keeps clear of everything the world placed", () => {
  const layout = placeAll();
  for (const s of layout.stick) expect(nearest({ x: s.x, z: s.z, r: s.scale / 2 }), `a stick at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`).toBeGreaterThan(0.1);
  for (const s of layout.crate) expect(nearest({ x: s.x, z: s.z, r: 0.4 })).toBeGreaterThan(0.5);
  for (const list of [layout.tree, layout.stump, layout.log, layout.rock, layout.reed]) for (const s of list) expect(nearest({ x: s.x, z: s.z, r: 0.5 * s.scale })).toBeGreaterThan(0.3);
});
