// Tests for where the Organizers board stands: on dry flat ground near the spawn, its face towards the spawn and the path and
// lifted over every beaver's head. Its two posts (all of it that is solid) keep clear of every leg of the worn path, the
// ways from the spawn to the dam and to the trading post's spots, the mushrooms and the ways "Eat mushrooms" walks to
// them, the Hoverboard, the Plane, the trampoline, the Campfire and Mrs. Beaver's spots and ways home, the other boards
// and everything the world placed; its face, seen from above, of whatever is as tall as it hangs; and from the reading
// spot, with the camera as "Read the organizers board" leaves it, no tree (its leaves and trunk, as assets/props.glb
// shapes them and the world places them) comes between the camera and any part of the face.
// Run: bun test src/features/organizers
import { expect, test } from "bun:test";
import { heightAt, pathAt, PATH, POND, SITE, WATER_LEVEL } from "../../world/terrain.ts";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { placeAll, SPAWN } from "../../world/place.ts";
import { placement, TREE_SINK } from "../../world/placement.ts";
import { homePlace, PLANK } from "../hoverboard/place.ts";
import { parkedPlace, SIZE } from "../plane/place.ts";
import { TRAMPOLINE } from "../trampoline/rules.ts";
import { CAMPFIRE, FIRE, SEAT } from "../mrs-beaver/reading.ts";
import { HIDING, HOME, wayHome } from "../mrs-beaver/rules.ts";
import { footprint as tradingPost, standAt, FRONT as POST_FRONT } from "../trade/place.ts";
import { footprint as topTen } from "../top-ten/place.ts";
import { footprint as bench, STAND as BENCH_STAND } from "../workbench/place.ts";
import { footprint as bulb } from "../lightbulb/place.ts";
import { SPOTS } from "../mushrooms/rules.ts";
import { SHOP, SHOP_CLEAR } from "../shop/place.ts";
import { LOOK_HEIGHT, REST_DISTANCE } from "../../player/camera.ts";
import { ALONG, BOARD, footprint, FRONT, POST_R, posts, READ_AT, READ_PITCH } from "./place.ts";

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

// The face's lower edge seen from above: from one end to the other.
const faceAt = (t: number) => ({ x: BOARD.x + ALONG.x * t * BOARD.width / 2, z: BOARD.z + ALONG.z * t * BOARD.width / 2 });
const offFace = (c: Circle) => offWay(c, faceAt(-1), faceAt(1));
// Where "Eat mushrooms" walks (src/features/tour/stations/mushrooms.ts): from the spawn to 3 m out from each of the
// three spots near it in turn, on the meadow's side (src/features/mushrooms/index.ts stand()), then to the spot.
const mushroomStand = (i: number, d: number) => { const s = SPOTS[i]!, r = Math.hypot(s.x, s.z); return { x: s.x - s.x / r * d, z: s.z - s.z / r * d }; };
const mushroomWalk = [SPAWN, ...[0, 1, 2].flatMap((i) => [mushroomStand(i, 3), mushroomStand(i, 0.6), SPOTS[i]!])];

test("it stands on two posts that are all of it in anyone's way", () => {
  expect(posts()).toHaveLength(2);
  for (const p of board) expect(p.r).toBeGreaterThan(POST_R);
});

test("the lower edge of its face is over every beaver's head", () => {
  const ground = heightAt(BOARD.x, BOARD.z);
  for (let t = -1; t <= 1; t += 0.02) {
    const p = faceAt(t);
    expect(ground + BOARD.lift - heightAt(p.x, p.z), `the face's edge over the ground ${(t * BOARD.width / 2).toFixed(1)} m along it`).toBeGreaterThanOrEqual(1.6);
  }
});

test("it stands on dry flat ground a few steps from the spawn", () => {
  for (const b of board) expect(heightAt(b.x, b.z)).toBeGreaterThan(WATER_LEVEL + 0.05);
  const heights = board.map((b) => heightAt(b.x, b.z));
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.2);
  expect(Math.hypot(BOARD.x - SPAWN.x, BOARD.z - SPAWN.z)).toBeLessThan(6);
});

test("its face looks towards the path and the spawn, and the camera behind a reading beaver is not pushed in by the bank", () => {
  expect(towards(SPAWN), "seen from the spawn, not from behind").toBeGreaterThan(0.3);
  // The path's middle line nearest the board.
  let near = { x: 0, z: 0 }, least = Infinity;
  for (let k = 1; k < PATH.length; k++) for (let t = 0; t <= 1; t += 0.01) {
    const [a, b] = leg(k), p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, d = Math.hypot(p.x - BOARD.x, p.z - BOARD.z);
    if (d < least) { least = d; near = p; }
  }
  expect(towards(near), "the path where it passes the board").toBeGreaterThan(0.7);
  const read = { x: BOARD.x + FRONT.x * READ_AT, z: BOARD.z + FRONT.z * READ_AT };
  expect(heightAt(read.x, read.z), "the reading spot, dry").toBeGreaterThan(WATER_LEVEL + 0.05);
  const camera = { x: read.x + FRONT.x * REST_DISTANCE * Math.cos(READ_PITCH), z: read.z + FRONT.z * REST_DISTANCE * Math.cos(READ_PITCH) };
  // The bank behind lower than the camera there (its ball's radius and a little), so it is not pushed in.
  const over = LOOK_HEIGHT + REST_DISTANCE * Math.sin(READ_PITCH);
  expect(heightAt(camera.x, camera.z) - heightAt(read.x, read.z)).toBeLessThan(over - 0.3);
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
  expect(nearest({ x: TRAMPOLINE.x, z: TRAMPOLINE.z, r: TRAMPOLINE.radius + 0.5 }), "the trampoline").toBeGreaterThan(2);
  for (const p of [...tradingPost(), ...topTen(), ...bulb()]) expect(nearest(p)).toBeGreaterThan(1);
  // The workbench's stump a little nearer, its working side (where a beaver stands at it) well away.
  for (const p of bench()) expect(nearest(p), "the workbench").toBeGreaterThan(0.75);
  expect(nearest({ ...BENCH_STAND, r: 0.3 }), "where a beaver works at the workbench").toBeGreaterThan(1);
});

test("its posts keep clear of the mushrooms and the ways the beaver walks to eat them", () => {
  SPOTS.forEach((s, i) => expect(nearest({ ...s, r: 0 }), `the mushrooms at spot ${i}`).toBeGreaterThan(1));
  for (let k = 1; k < mushroomWalk.length; k++) expect(nearestWay(mushroomWalk[k - 1]!, mushroomWalk[k]!), `the way to the mushrooms, step ${k}`).toBeGreaterThan(0.6);
});

test("its face, high up, keeps clear of the trees, the Shop, the other boards, the parked plane and the air over the trampoline", () => {
  for (const t of placeAll().tree) expect(offFace({ x: t.x, z: t.z, r: 0.5 * t.scale }), `a tree at ${t.x.toFixed(1)}, ${t.z.toFixed(1)}`).toBeGreaterThan(0.3);
  expect(offFace({ ...SHOP, r: SHOP_CLEAR }), "the Shop, its sign and the Calendar board").toBeGreaterThan(0);
  for (const p of [...tradingPost(), ...topTen(), ...bulb()]) expect(offFace(p)).toBeGreaterThan(0.5);
  const plane = parkedPlace(SPAWN, heightAt, WATER_LEVEL);
  expect(offFace({ x: plane.x, z: plane.z, r: SIZE.span / 2 }), "the parked plane").toBeGreaterThan(1);
  expect(offFace({ x: TRAMPOLINE.x, z: TRAMPOLINE.z, r: TRAMPOLINE.radius + 0.5 }), "the air over the trampoline").toBeGreaterThan(1);
});

// The trees as the world draws them: each variant's triangles (leaves and wood) from assets/props.glb, in the template's
// space (the game takes the nodes out of the glb's root, so as they are), placed by world/placement.ts; the variants
// are the glb's tree_<n> nodes in the order src/props/index.ts loads them.
const glb = new Uint8Array(await Bun.file(new URL("../../../assets/props.glb", import.meta.url)).arrayBuffer());
const glbView = new DataView(glb.buffer), jsonLength = glbView.getUint32(12, true), binAt = 20 + jsonLength + 8;
const gltf = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLength))) as {
  nodes: { name?: string; mesh?: number; children?: number[] }[];
  meshes: { primitives: { indices: number; attributes: { POSITION: number } }[] }[];
  accessors: { bufferView: number; byteOffset?: number; count: number; componentType: number }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
};
const numbers = (index: number, size: 1 | 3) => {
  const a = gltf.accessors[index]!, view = gltf.bufferViews[a.bufferView]!, at = binAt + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const bytes = size === 3 ? 4 : a.componentType === 5125 ? 4 : 2, stride = view.byteStride ?? bytes * size, out: number[] = [];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) {
    const o = at + i * stride + k * bytes;
    out.push(size === 3 ? glbView.getFloat32(o, true) : bytes === 4 ? glbView.getUint32(o, true) : glbView.getUint16(o, true));
  }
  return out;
};
const TREE_SHAPES = gltf.nodes.filter((x) => /^tree_[0-9]+$/.test(x.name ?? ""))
  .sort((a, b) => a.name!.localeCompare(b.name!, "en", { numeric: true })).map((node) => {
  const triangles: number[][] = [];
  for (const child of node.children ?? []) for (const p of gltf.meshes[gltf.nodes[child]!.mesh!]!.primitives) {
    const at = numbers(p.attributes.POSITION, 3), index = numbers(p.indices, 1);
    for (let i = 0; i < index.length; i += 3) triangles.push([0, 1, 2].flatMap((k) => at.slice(3 * index[i + k]!, 3 * index[i + k]! + 3)));
  }
  return triangles;
});
type V = readonly [number, number, number];
/** Whether the segment from o to o + d passes through the triangle t (9 numbers), short of its ends. */
const crosses = (o: V, d: V, t: number[]) => {
  const e1 = [t[3]! - t[0]!, t[4]! - t[1]!, t[5]! - t[2]!], e2 = [t[6]! - t[0]!, t[7]! - t[1]!, t[8]! - t[2]!];
  const p = [d[1] * e2[2]! - d[2] * e2[1]!, d[2] * e2[0]! - d[0] * e2[2]!, d[0] * e2[1]! - d[1] * e2[0]!];
  const det = e1[0]! * p[0]! + e1[1]! * p[1]! + e1[2]! * p[2]!;
  if (Math.abs(det) < 1e-12) return false;
  const s = [o[0] - t[0]!, o[1] - t[1]!, o[2] - t[2]!], u = (s[0]! * p[0]! + s[1]! * p[1]! + s[2]! * p[2]!) / det;
  if (u < 0 || u > 1) return false;
  const q = [s[1]! * e1[2]! - s[2]! * e1[1]!, s[2]! * e1[0]! - s[0]! * e1[2]!, s[0]! * e1[1]! - s[1]! * e1[0]!];
  const v = (d[0] * q[0]! + d[1] * q[1]! + d[2] * q[2]!) / det;
  if (v < 0 || u + v > 1) return false;
  const along = (e2[0]! * q[0]! + e2[1]! * q[1]! + e2[2]! * q[2]!) / det;
  return along > 0 && along < 1;
};

test("from its reading spot nothing of a tree comes between the camera and its face", () => {
  // The camera as the station leaves it: behind the beaver at the reading spot, REST_DISTANCE back over its look height.
  const read = { x: BOARD.x + FRONT.x * READ_AT, z: BOARD.z + FRONT.z * READ_AT };
  const camera: V = [read.x + FRONT.x * REST_DISTANCE * Math.cos(READ_PITCH), heightAt(read.x, read.z) + LOOK_HEIGHT + REST_DISTANCE * Math.sin(READ_PITCH),
    read.z + FRONT.z * REST_DISTANCE * Math.cos(READ_PITCH)];
  const ground = heightAt(BOARD.x, BOARD.z);
  // Points all over the face, edges and corners too.
  const face: V[] = [];
  for (let i = 0; i <= 40; i++) for (let j = 0; j <= 20; j++) {
    const t = (i / 20 - 1) * BOARD.width / 2;
    face.push([BOARD.x + ALONG.x * t, ground + BOARD.lift + j / 20 * BOARD.height, BOARD.z + ALONG.z * t]);
  }
  // The room the sight lines take up, to leave out the triangles nowhere near it.
  const lo = [0, 1, 2].map((k) => Math.min(camera[k]!, ...face.map((p) => p[k]!))), hi = [0, 1, 2].map((k) => Math.max(camera[k]!, ...face.map((p) => p[k]!)));
  placeAll().tree.forEach((tree, i) => {
    const m = placement(tree, TREE_SINK);
    const near = TREE_SHAPES[tree.variant % TREE_SHAPES.length]!.map((t) =>
      [0, 3, 6].flatMap((k) => Vector3.TransformCoordinates(new Vector3(t[k]!, t[k + 1]!, t[k + 2]!), m).asArray())).filter((w) => [0, 1, 2].every((k) => Math.max(w[k]!, w[k + 3]!, w[k + 6]!) >= lo[k]! && Math.min(w[k]!, w[k + 3]!, w[k + 6]!) <= hi[k]!));
    if (!near.length) return;
    const covered = face.filter((p) => near.some((t) => crosses(camera, [p[0] - camera[0], p[1] - camera[1], p[2] - camera[2]], t)));
    expect(covered.length, `tree ${i} at ${tree.x.toFixed(1)}, ${tree.z.toFixed(1)} covers the face at ${covered.slice(0, 3).map((p) => p.map((n) => n.toFixed(1)).join(", ")).join("; ")}`).toBe(0);
  });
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
