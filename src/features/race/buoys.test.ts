// The buoys' models: each one solid from the float up to its top, with no gap where air shows between two parts.
// Run: bun test src/features/race/buoys.test.ts
import { expect, test } from "bun:test";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import { Scene } from "@babylonjs/core/scene.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { buildFloat, buildPost } from "./buoys.ts";

/** The heights the mesh's triangles cover, joined where they touch or overlap. */
function heightBands(mesh: Mesh) {
  const y = mesh.getVerticesData(VertexBuffer.PositionKind)!, index = mesh.getIndices()!;
  const spans: [number, number][] = [];
  for (let t = 0; t < index.length; t += 3) {
    const ys = [0, 1, 2].map((k) => y[index[t + k]! * 3 + 1]!);
    spans.push([Math.min(...ys), Math.max(...ys)]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const bands: [number, number][] = [];
  for (const [lo, hi] of spans) {
    const last = bands.at(-1);
    if (last && lo <= last[1] + 1e-6) last[1] = Math.max(last[1], hi);
    else bands.push([lo, hi]);
  }
  return bands;
}

const scene = new Scene(new NullEngine());
const red = new StandardMaterial("red", scene), cream = new StandardMaterial("cream", scene); // only the shape counts here

test("a start buoy is one solid from its float to the top of its red ball", () => {
  const bands = heightBands(buildPost(scene, red, cream));
  expect(bands).toHaveLength(1);
  expect(bands[0]![1]).toBeGreaterThan(0.6); // m: still a tall post
});

test("a ring buoy is one solid from its float to its red top", () => {
  expect(heightBands(buildFloat(scene, red, cream))).toHaveLength(1);
});
