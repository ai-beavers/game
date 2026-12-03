import { hex } from "./color.ts";
import { material } from "./models.ts";
// The ground: one height function for the whole place, and the mesh and physics colliders made from the same samples.
//
//   heightAt(x, z)                 ground height; pure, also used by the tests and the placement rules
//   shape(rim)                     heightAt and slopeAt for a bank starting rim m out: shape(FIRST_RIM) is the ground
//                                  the first, smaller clearing's things were placed on (place.ts)
//   groundAt(x, z)                 the ground as drawn and collided: over samples of heightAt, within 0.1 m of it in the pond
//   buildTerrain(stage)            adds the ground mesh and its fixed colliders (groundColliders), returns the mesh
//
// The layout, in metres, y up, +z is where the beaver looks at the start:
//   meadow clearing around (0, 0), about 66 m across, closed by a bank that rises 4 m into thicket
//   pond at POND, 1.2 m deep, a shallow shore all round, a basin 3 m deep in its south side (BASIN); the building
//   site SITE is flat at its west shore
//   hill at HILL, 3 m high: the side facing the clearing is walkable (< 25°), the side facing the bank is steep
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import { Vector2 } from "@babylonjs/core/Maths/math.vector.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { Stage } from "../engine.ts";
import { GROUND, heightfield, type Physics } from "../physics.ts";
import { fbm, mix, noise, seeded, smoothstep } from "./noise.ts";

export const WATER_LEVEL = 0;
export const POND = { x: 5, z: 5, radius: 3.7, depth: 1.2 };
export const SITE = { x: -0.8, z: 4.8, radius: 1.6, height: 0.1 };
export const HILL = { x: -8, z: -7, height: 3, gentle: 10, steep: 3.6 };
export const RIM = 33; // where the bank starts, from the middle
/** Where the bank started before the clearing grew to four times its area: what was placed then is placed against
 *  the ground as it was (place.ts), so saved games find their trees where they left them. */
export const FIRST_RIM = 16.5;
export const SIZE = 180, CELL = 0.5; // the ground mesh: SIZE m square, one sample every CELL m

const gentleDir = new Vector2(-HILL.x, -HILL.z).normalize(); // the hill's walkable side faces the clearing

/** Where the evening sun goes down (src/features/sky/clock.ts: from 30° high at 17:30 to the horizon at 20:20 it
 *  moves from about 29° to 2° of atan2(z, x)): the bank is low there and no far trees stand in it. */
export const SUNSET = { angle: 0.28, width: 0.46 };
/** 1 in the middle of the gap the evening sun shines through, 0 outside it. */
export function sunsetGap(x: number, z: number) {
  const off = Math.atan2(z, x) - SUNSET.angle;
  return smoothstep(SUNSET.width, SUNSET.width * 0.5, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))));
}

/** Distance from the middle with a wobble, so the bank is not a circle. */
const rimDistance = (x: number, z: number) => Math.hypot(x, z) + fbm(x * 0.08 + 3, z * 0.08 - 2, 3) * 3;

/** How far out a point lies from the pond's centre: 1 at the (wobbly) rim of the pond basin. */
export function pondRatio(x: number, z: number) {
  const dx = x - POND.x, dz = z - POND.z, d = Math.hypot(dx, dz);
  const a = Math.atan2(dz, dx);
  return d / (POND.radius * (1 + 0.1 * noise(Math.cos(a) * 1.5 + 7, Math.sin(a) * 1.5)));
}

export function hillHeight(x: number, z: number) {
  const dx = x - HILL.x, dz = z - HILL.z, d = Math.hypot(dx, dz);
  const facing = d > 1e-6 ? (dx * gentleDir.x + dz * gentleDir.y) / d : 1;
  const reach = mix(HILL.steep, HILL.gentle, smoothstep(-0.35, 0.65, facing));
  return HILL.height * smoothstep(1, 0, d / reach);
}

/** The ground's height and steepness for a clearing whose bank starts `rim` m from the middle. */
export function shape(rim: number) {
  const height = (x: number, z: number) => shapedHeight(x, z, rim);
  /** Steepness at a place, as rise over run (1 = 45°). */
  const slope = (x: number, z: number, e = 0.25) =>
    Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e);
  return { heightAt: height, slopeAt: slope };
}

function shapedHeight(x: number, z: number, rim: number): number {
  // The meadow: gently uneven.
  let h = 0.16 + fbm(x * 0.11, z * 0.11, 3) * 0.24;
  h = Math.max(h, h * 0.3 + hillHeight(x, z));
  // The bank at the edge, then land that keeps rising into far hills.
  // Low where the evening sun goes down; inside the clearing (r < rim) nothing changes.
  const r = rimDistance(x, z), gap = sunsetGap(x, z);
  h += 4 * smoothstep(rim, rim + 6, r) * (1 - 0.7 * gap);
  h += (Math.max(0, r - rim - 6) * 0.08 + 2 * smoothstep(rim + 6, rim + 25, r) * (0.6 + fbm(x * 0.04, z * 0.04, 2))) * (1 - 0.85 * gap);
  // The building site: levelled.
  const ds = Math.hypot(x - SITE.x, z - SITE.z);
  h = mix(SITE.height, h, smoothstep(SITE.radius, SITE.radius + 1.4, ds));
  // The pond: a bowl with a flat floor and a shallow shore, and the deep basin sunk into its south side.
  const t = pondRatio(x, z);
  h = mix(WATER_LEVEL - POND.depth, h, smoothstep(0.2, 1.3, t));
  return t < SHELF ? mix(Math.min(h, basinHeight(x, z)), h, smoothstep(SHELF - 0.12, SHELF, t)) : h;
}

/** The deep part: a basin about 3 m below the full pond on its south side, away from the dam (west shore) and the
 *  lodge (the middle). Longer along the bank than across; a steep drop-off from the shelf, a gentler slope up towards
 *  the middle, an uneven floor. It stays inside pondRatio SHELF, so the shallows along the bank (where the reeds and
 *  frogs are and the beaver wades), the shoreline and everything placed on land stay as they were. */
export const BASIN = { x: 4.1, z: 2.85, depth: 3, along: 2.4, across: 1.1 };
export const SHELF = 0.84;
/** rad: the steepest the shore rises anywhere round the pond (world.test.ts holds it to that). */
export const SHORE_SLOPE = 30 * Math.PI / 180;
const basinAlong = new Vector2(1, -0.25).normalize(); // roughly along the south bank
/** How far out a point lies in the deep basin's own shape: under 0.5 on its floor, 1.05 where its sides meet the
 *  pond's bowl. basinHeight cuts the basin by it. */
export function basinReach(x: number, z: number) {
  const dx = x - BASIN.x, dz = z - BASIN.z;
  const a = (dx * basinAlong.x + dz * basinAlong.y) / BASIN.along, b = (-dx * basinAlong.y + dz * basinAlong.x) / BASIN.across;
  // across > 0 is towards the middle (north): there the side rises gently, towards the bank it drops off steeply
  return Math.hypot(a, b > 0 ? b * 0.6 : b * 1.15) * (1 + 0.12 * noise(x * 1.3 + 21, z * 1.3 - 4));
}
/** basinReach within which a point lies over the deep basin: its floor and the steep part of its sides. */
export const OVER_BASIN = 0.8;
/** Whether a point lies over the deep basin, by the same shape the basin is cut by (and inside the shelf it is cut in). */
export const overBasin = (x: number, z: number) => basinReach(x, z) < OVER_BASIN && pondRatio(x, z) < SHELF;
export function basinHeight(x: number, z: number) {
  const e = basinReach(x, z);
  const floor = WATER_LEVEL - BASIN.depth + 0.25 * fbm(x * 0.9 - 13, z * 0.9 + 6, 2) + 0.12 * smoothstep(0.1, 0.5, e);
  return mix(floor, WATER_LEVEL, smoothstep(0.5, 1.05, e));
}

const clearing = shape(RIM);
/** The ground's height in the clearing as it is; pure, also used by the tests and the placement rules. */
export const heightAt = (x: number, z: number) => clearing.heightAt(x, z);
/** Steepness at a place, as rise over run (1 = 45°). */
export const slopeAt = (x: number, z: number) => clearing.slopeAt(x, z);


/** The worn path, as a line on the plan, m: from behind the spawn (place.ts SPAWN) to the building site, east of Mrs.
 *  Beaver's waiting spot and the crates; world.test.ts holds it to those places. */
export const PATH = [[-1.4, -6.5], [-1.5, -3], [-1.3, 1.2], [-0.7, 3.4]] as const;
/** 1 on the path's trodden middle (about 1.1 m wide), 0 in the meadow beside it; the edge wanders. */
export function pathAt(x: number, z: number) {
  const px = x + noise(x * 0.35 + 50, z * 0.35) * 0.4, pz = z + noise(x * 0.35, z * 0.35 + 90) * 0.4;
  let near = Infinity;
  for (let i = 1; i < PATH.length; i++) {
    const [ax, az] = PATH[i - 1]!, [bx, bz] = PATH[i]!, dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
    near = Math.min(near, Math.hypot(px - ax - dx * t, pz - az - dz * t));
  }
  return near > 1.4 ? 0 : 1 - smoothstep(0.55, 1.1, near + noise(x * 2.3, z * 2.3) * 0.15);
}

const PALETTE = {
  path: hex(0x8f7248), grass: hex(0x56732a), lush: hex(0x3f6122), dry: hex(0x8a8a3c), earth: hex(0x6e5638), sand: hex(0xa89572),
  mud: hex(0x3a3324), rock: hex(0x7a766c), forest: hex(0x3b4424),
};

/** Ground colour at a place, linear RGB, written into `out`. */
export function groundColor(x: number, z: number, h: number, slope: number, out: Color3) {
  out.copyFrom(PALETTE.grass);
  Color3.LerpToRef(out, PALETTE.lush, smoothstep(-0.25, 0.35, fbm(x * 0.15 + 11, z * 0.15, 3)), out);
  Color3.LerpToRef(out, PALETTE.dry, smoothstep(0.15, 0.45, fbm(x * 0.09 - 5, z * 0.09 + 8, 3)) * 0.7, out);
  // Bare earth: the building site, and a few worn patches.
  const ds = Math.hypot(x - SITE.x, z - SITE.z);
  Color3.LerpToRef(out, PALETTE.earth, Math.max(1 - smoothstep(SITE.radius - 0.3, SITE.radius + 0.9, ds) + noise(x * 2, z * 2) * 0.25,
    smoothstep(0.32, 0.5, fbm(x * 0.3 + 40, z * 0.3, 2))) * 0.9, out);
  Color3.LerpToRef(out, PALETTE.path, pathAt(x, z) * 0.9, out);
  // Forest floor up on the bank.
  const bank = smoothstep(RIM + 0.3, RIM + 2.5, rimDistance(x, z));
  Color3.LerpToRef(out, PALETTE.forest, bank, out);
  // Sand at the water, mud below it.
  const near = 1 - smoothstep(1.15, 1.6, pondRatio(x, z));
  Color3.LerpToRef(out, PALETTE.sand, near * (1 - smoothstep(0.12, 0.35 + noise(x * 3, z * 3) * 0.1, h)), out);
  Color3.LerpToRef(out, PALETTE.mud, smoothstep(-0.25, -0.7, h), out); // below the lowest level the pond has: sand shows through the shallows
  // Rock where it is steep; on the bank only in patches, it is earth and roots there.
  Color3.LerpToRef(out, PALETTE.rock, smoothstep(0.7, 1.05, slope + noise(x * 1.7, z * 1.7) * 0.12) * (1 - bank), out);
  Color3.LerpToRef(out, PALETTE.earth, bank * Math.max(0, noise(x * 0.7, z * 0.7)) * 0.7, out);
  return out;
}

/** The basin's wall drops up to 2 m within one CELL; there the ground is sampled FINE.split times finer, so what is
 *  drawn and collided stays within 0.1 m of heightAt (world.test.ts). A rectangle on the coarse grid's lines, m. */
export const FINE = { x0: 2, z0: 1.5, x1: 6.5, z1: 4.5, split: 8 };

/** A grid of samples: heights[j * nx + i] at (x0 + i * cell, z0 + j * cell). */
interface Grid { x0: number; z0: number; cell: number; nx: number; nz: number; heights: Float32Array }

/** Height over a grid's triangles: two a cell, split from (i + 1, j) to (i, j + 1), as the mesh and Havok's
 *  heightfield split them. */
function overGrid(g: Grid, x: number, z: number) {
  const u = Math.min(Math.max((x - g.x0) / g.cell, 0), g.nx - 1), v = Math.min(Math.max((z - g.z0) / g.cell, 0), g.nz - 1);
  const i = Math.min(Math.floor(u), g.nx - 2), j = Math.min(Math.floor(v), g.nz - 2), fu = u - i, fv = v - j;
  const at = (a: number, b: number) => g.heights[(j + b) * g.nx + i + a]!;
  return fu + fv <= 1 ? at(0, 0) + (at(1, 0) - at(0, 0)) * fu + (at(0, 1) - at(0, 0)) * fv
    : at(1, 1) + (at(0, 1) - at(1, 1)) * (1 - fu) + (at(1, 0) - at(1, 1)) * (1 - fv);
}

function grid(x0: number, z0: number, cell: number, nx: number, nz: number, sample: (x: number, z: number, i: number, j: number) => number): Grid {
  const heights = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) heights[j * nx + i] = sample(x0 + i * cell, z0 + j * cell, i, j);
  return { x0, z0, cell, nx, nz, heights };
}

let grids: { coarse: Grid; fine: Grid } | undefined;
/** The samples the ground is drawn and collided from, made once: every CELL over the whole map, and the FINE patch,
 *  whose edge samples lie on the coarse triangles' edges so the two meet without a crack. */
function groundGrids() {
  if (grids) return grids;
  const n = Math.round(SIZE / CELL) + 1, coarse = grid(-SIZE / 2, -SIZE / 2, CELL, n, n, heightAt);
  const cell = CELL / FINE.split, nx = Math.round((FINE.x1 - FINE.x0) / cell) + 1, nz = Math.round((FINE.z1 - FINE.z0) / cell) + 1;
  const fine = grid(FINE.x0, FINE.z0, cell, nx, nz, (x, z, i, j) =>
    i === 0 || j === 0 || i === nx - 1 || j === nz - 1 ? overGrid(coarse, x, z) : heightAt(x, z));
  return grids = { coarse, fine };
}

const inFine = (x: number, z: number) => x >= FINE.x0 && x <= FINE.x1 && z >= FINE.z0 && z <= FINE.z1;
/** The height of the ground as drawn and as its collider has it: over the same samples and triangles. Within 0.1 m
 *  of heightAt in the pond; what stands or swims on the ground reads this one (World.heightAt). */
export function groundAt(x: number, z: number) {
  const { coarse, fine } = groundGrids();
  return overGrid(inFine(x, z) ? fine : coarse, x, z);
}

/** A grid's vertices (x, h, z) and its triangles, numbered from `first`; the coarse grid leaves out the FINE patch. */
function surface(g: Grid, coarse: boolean, first = 0) {
  const positions = new Float32Array(g.nx * g.nz * 3), indices: number[] = [];
  for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) positions.set([g.x0 + i * g.cell, g.heights[j * g.nx + i]!, g.z0 + j * g.cell], (j * g.nx + i) * 3);
  for (let j = 0; j < g.nz - 1; j++) for (let i = 0; i < g.nx - 1; i++) {
    if (coarse && inFine(g.x0 + (i + 0.5) * g.cell, g.z0 + (j + 0.5) * g.cell)) continue;
    const a = first + j * g.nx + i, b = a + 1, c = a + g.nx, d = c + 1;
    indices.push(a, b, c, b, d, c);
  }
  return { positions, indices };
}

/** The ground's colliders over the same samples and triangles, both heightfields in the GROUND group (Havok splits
 *  their cells as the mesh does; a triangle mesh it stores compressed, a centimetre off). The coarse grid's is sunk
 *  out of the way under the FINE patch. The patch's is square (src/physics.ts: heightfield), so it runs on past the
 *  patch over the coarse ground: there its samples lie on the coarse grid's triangles, and it is the same surface. */
export function groundColliders(physics: Physics, scene: Scene) {
  const { coarse, fine } = groundGrids(), n = coarse.nx, heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = coarse.x0 + i * CELL, z = coarse.z0 + j * CELL, h = coarse.heights[j * n + i]!;
    heights[i + j * n] = x > FINE.x0 && x < FINE.x1 && z > FINE.z0 && z < FINE.z1 ? h - 10 : h;
  }
  physics.fixed(heightfield(scene, n, SIZE, heights), GROUND, 0.9);
  const side = Math.max(fine.nx, fine.nz), patch = new Float32Array(side * side), size = (side - 1) * fine.cell;
  for (let m = 0; m < side; m++) for (let k = 0; k < side; k++) {
    patch[k + m * side] = k < fine.nx && m < fine.nz ? fine.heights[m * fine.nx + k]! : overGrid(coarse, fine.x0 + k * fine.cell, fine.z0 + m * fine.cell);
  }
  physics.fixed(heightfield(scene, side, size, patch), GROUND, 0.9, { x: fine.x0 + size / 2, y: 0, z: fine.z0 + size / 2 });
}

/** The ground mesh and its collider, from the same samples (groundGrids). */
export function buildTerrain({ scene, physics }: Stage) {
  const grids = groundGrids(), count = grids.coarse.heights.length + grids.fine.heights.length;
  const land = surface(grids.coarse, true), patch = surface(grids.fine, false, grids.coarse.heights.length);
  const positions = new Float32Array(count * 3), colors = new Float32Array(count * 4), color = new Color3();
  positions.set(land.positions);
  positions.set(patch.positions, land.positions.length);
  for (let k = 0; k < count; k++) {
    const x = positions[k * 3]!, h = positions[k * 3 + 1]!, z = positions[k * 3 + 2]!;
    groundColor(x, z, h, slopeAt(x, z), color).toArray(colors, k * 4);
    colors[k * 4 + 3] = 1;
  }
  const indices = new Uint32Array([...land.indices, ...patch.indices]);
  const geometry = new VertexData();
  geometry.positions = positions;
  geometry.indices = indices;
  geometry.uvs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    geometry.uvs[i*2] = positions[i*3]! / 2.5;
    geometry.uvs[i*2+1] = positions[i*3+2]! / 2.5;
  }
  geometry.normals = new Float32Array(positions.length);
  VertexData.ComputeNormals(positions, indices, geometry.normals);
  geometry.colors = colors;
  const mesh = new Mesh("ground", scene);
  geometry.applyToMesh(mesh);
  mesh.receiveShadows = true;
  const soil = material(scene, "meadow", 0xffffff);
  const grain = new DynamicTexture("soil grain", 128, scene, true);
  const ink = grain.getContext(), random = seeded(19);
  ink.fillStyle = "#eee";
  ink.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 3600; i++) {
    ink.fillStyle = i % 2 ? "rgba(65,57,33,0.18)" : "rgba(255,255,235,0.5)";
    ink.fillRect(random()*128, random()*128, 0.8+random()*2.8, 0.7+random()*1.4);
  }
  grain.wrapU = grain.wrapV = DynamicTexture.WRAP_ADDRESSMODE;
  grain.update();
  soil.diffuseTexture = grain;
  // A finer grain for close up: specks and short strokes on mid grey (grey leaves the colour as it is), every
  // 0.6 m, turned against the coarse layer so the two never line up; from afar its mipmaps fade to plain grey.
  const fine = new DynamicTexture("soil detail", 256, scene, true), pen = fine.getContext();
  pen.fillStyle = "rgb(128,128,128)";
  pen.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 12000; i++) {
    const shade = random() < 0.55 ? 20 + random() * 60 : 190 + random() * 65, x = random() * 256, y = random() * 256;
    const turn = random() * Math.PI, long = 1 + random() * 4, wide = 0.7 + random() * 0.8;
    pen.fillStyle = `rgb(${shade},${shade},${shade},${0.4 + random() * 0.5})`;
    for (const [dx, dy] of [[0, 0], [-256, 0], [0, -256], [-256, -256]] as const) { // drawn again across the edges, so it tiles
      pen.setTransform(Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), x + dx, y + dy);
      pen.fillRect(-long / 2, -wide / 2, long, wide);
    }
  }
  pen.setTransform(1, 0, 0, 1, 0, 0);
  fine.wrapU = fine.wrapV = DynamicTexture.WRAP_ADDRESSMODE;
  fine.uScale = fine.vScale = 4.3;
  fine.wAng = 0.61;
  fine.level = 2; // the ambient texture multiplies the lit colour: mid grey times 2 is 1
  fine.update();
  soil.ambientTexture = fine;
  mesh.material = soil;
  groundColliders(physics, scene);
  return mesh;
}
