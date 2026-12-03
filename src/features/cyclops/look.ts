// What the Cyclops looks like: an original creature of this pond, built from simple shapes with vertex colours under one
// plain daylight-lit material, wet and a little shiny. A broad, round-shouldered body of grey-green mossy skin, long
// arms hanging into the water, a short neck and a round head with one large amber eye under a heavy brow, small
// pointed ears and a wide flat mouth; pondweed hangs off its head and shoulders like hair. Three meshes: the body, the
// head (it turns on the neck) and the eyelid (it closes for the blink).
//
//   const look = buildCyclops(stage)
//   look.place(x, y, z, yaw)    the body: y the water line when fully risen (its head's top TOP m over it)
//   look.turn(yaw)              the head, relative to the body
//   look.lid(shut)              0 … 1: the eyelid open … shut
//   look.show(on)               drawn or hidden entirely
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { Stage } from "../../engine.ts";
import { hex } from "../../world/color.ts";

const SKIN = hex(0x7d9070), SKIN_DARK = hex(0x66785a), MOSS = hex(0x5f8530), MOSS_LIGHT = hex(0x86a540);
const WEED = [0x4f7a26, 0x648f2e, 0x3f6620, 0x7a9c36].map((c) => hex(c));
const WHITE = hex(0xeae6d2), IRIS = hex(0xc8962e), PUPIL = hex(0x111111), MOUTH = hex(0x2b2420);

/** m from the water line to the top of its head, fully risen. */
export const TOP = 4.05;
/** m over the water line the neck, where the head turns. */
const NECK = 2.45;
/** The eye, in the head's frame: its middle and its diameter. */
const EYE = { y: 0.82, z: 0.6, d: 0.62 };

const paint = (mesh: Mesh, c: Color3) => {
  const n = mesh.getTotalVertices(), colours = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) colours.set([c.r, c.g, c.b, 1], i * 4);
  mesh.setVerticesData(VertexBuffer.ColorKind, colours);
  return mesh;
};

/** A seeded random, so the creature looks the same on every visit. */
function random(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function ball(scene: Scene, c: Color3, d: number, at: [number, number, number], scale: [number, number, number] = [1, 1, 1], segments = 12) {
  const m = paint(MeshBuilder.CreateSphere("cyclops part", { diameter: d, segments }, scene), c);
  m.scaling.set(...scale); m.position.set(...at);
  return m;
}

/** A strand of pondweed hanging from `from`, falling `length` m and bowing outwards along `out`. */
function strand(scene: Scene, from: Vector3, out: Vector3, length: number, r: () => number) {
  const path: Vector3[] = [];
  for (let i = 0; i <= 6; i++) {
    const k = i / 6, bow = Math.sin(k * Math.PI * 0.8) * 0.12 + k * 0.05;
    path.push(from.add(out.scale(bow)).add(new Vector3((r() - 0.5) * 0.04, -k * length, (r() - 0.5) * 0.04)));
  }
  const radius = 0.045 + r() * 0.035;
  const tube = MeshBuilder.CreateTube("cyclops weed", { path, radiusFunction: (i) => radius * (1 - (i / 6) * 0.6), tessellation: 5, cap: Mesh.CAP_END }, scene);
  return paint(tube, WEED[Math.floor(r() * WEED.length)]!);
}

function merge(parts: Mesh[], name: string, material: StandardMaterial) {
  const mesh = Mesh.MergeMeshes(parts, true, true)!;
  mesh.name = name; mesh.material = material; mesh.isPickable = false; mesh.receiveShadows = true;
  return mesh;
}

export function buildCyclops(stage: Stage) {
  const { scene } = stage, r = random(1871);
  const mat = new StandardMaterial("cyclops", scene);
  mat.diffuseColor = Color3.White();
  mat.specularColor.setAll(0.12); mat.specularPower = 24; // wet from the pond

  const root = new TransformNode("cyclops", scene);
  // ---- the body: chest and belly going down into the water, round shoulders, long arms hanging --------------------
  const body: Mesh[] = [
    ball(scene, SKIN, 1, [0, 0.3, 0], [2.2, 4.2, 1.5], 18),
    ball(scene, SKIN, 1, [0, 1.25, 0.18], [1.9, 1.7, 1.3], 14), // the chest, forward a little
    ball(scene, SKIN, 1, [0, 1.95, -0.08], [2.5, 0.95, 1.35], 16), // the hunched top of the back, from shoulder to shoulder
  ];
  for (const side of [-1, 1]) {
    body.push(ball(scene, SKIN, 1.25, [side * 1.08, 1.85, -0.02], [1, 0.85, 1]));
    const arm = paint(MeshBuilder.CreateCylinder("cyclops arm", { height: 2.8, diameterTop: 0.78, diameterBottom: 0.6, tessellation: 12 }, scene), SKIN);
    arm.position.set(side * 1.38, 0.65, 0.08); arm.rotation.z = side * 0.13;
    body.push(arm);
    // Moss over the shoulders and down the arms.
    for (let k = 0; k < 7; k++) body.push(ball(scene, k % 2 ? MOSS : MOSS_LIGHT, 0.4 + r() * 0.35, [side * (0.55 + r() * 0.8), 2.1 + r() * 0.3, (r() - 0.5) * 0.9], [1, 0.4, 1], 7));
  }
  // Moss grown in patches over the chest and back.
  for (let k = 0; k < 12; k++) {
    const a = (r() - 0.5) * 2.6 + (k % 2 ? Math.PI : 0), y = 0.2 + r() * 1.9;
    const patch = ball(scene, k % 3 ? MOSS : MOSS_LIGHT, 0.45 + r() * 0.4, [Math.sin(a) * 1.0, y, Math.cos(a) * 0.72], [1, 0.8, 0.35], 7);
    patch.rotation.y = a; // lying on the skin
    body.push(patch);
  }
  const neck = paint(MeshBuilder.CreateCylinder("cyclops neck", { height: 0.7, diameter: 0.95, tessellation: 14 }, scene), SKIN);
  neck.position.y = NECK; body.push(neck);
  // Pondweed over the shoulders, hanging down the chest, back and arms.
  for (let k = 0; k < 34; k++) {
    const side = k % 2 ? 1 : -1, a = r() * Math.PI * 2, x = side * (0.55 + r() * 0.8);
    const from = new Vector3(x, 2.15 + r() * 0.2 - Math.abs(x) * 0.12, Math.sin(a) * 0.45);
    body.push(strand(scene, from, new Vector3(side * 0.6, 0, Math.sin(a)).normalize(), 1.1 + r() * 1.3, r));
  }
  const torso = merge(body, "cyclops body", mat);
  torso.parent = root;

  // ---- the head: round, a little taller than wide, on the neck ----------------------------------------------------
  const head = new TransformNode("cyclops head", scene);
  head.parent = root; head.position.y = NECK;
  const face: Mesh[] = [
    ball(scene, SKIN, 1.6, [0, 0.75, 0], [1, 1.05, 0.95], 18),
    ball(scene, SKIN, 1.2, [0, 0.45, 0.2], [1.05, 0.7, 1], 14), // the jaw
    ball(scene, MOSS, 1.45, [0, 1.12, -0.12], [1, 0.45, 0.95], 12), // moss on the crown
    ball(scene, MOSS, 1.15, [0, 1.15, 0.5], [1.2, 0.34, 0.52], 10), // the heavy brow, mossy on top
    ball(scene, SKIN_DARK, 1.0, [0, 1.12, 0.6], [1.15, 0.28, 0.45], 10),
    ball(scene, MOUTH, 1, [0, 0.3, 0.76], [0.62, 0.06, 0.18], 10), // the wide flat mouth
    ball(scene, SKIN_DARK, 0.26, [0, 0.55, 0.86], [1, 0.8, 0.8], 8), // a blunt nose
    ball(scene, WHITE, EYE.d, [0, EYE.y, EYE.z], [1, 1, 1], 16),
    ball(scene, IRIS, 0.38, [0, EYE.y, EYE.z + 0.25], [1, 1, 0.35], 14),
    ball(scene, PUPIL, 0.18, [0, EYE.y, EYE.z + 0.3], [1, 1.25, 0.3], 10),
  ];
  for (const side of [-1, 1]) {
    const ear = ball(scene, SKIN, 0.5, [side * 0.8, 0.85, -0.05], [0.35, 0.8, 0.55], 8);
    ear.rotation.z = -side * 0.5;
    face.push(ear);
  }
  // Pondweed hanging from the crown like hair, all round but the face.
  for (let k = 0; k < 28; k++) {
    const a = Math.PI * (0.32 + r() * 1.36) + Math.PI / 2, up = 0.35 + r() * 0.5; // a: round the back, from one cheek to the other
    const out = new Vector3(Math.cos(a), 0, Math.sin(a));
    const from = new Vector3(out.x * 0.78 * Math.cos(up), 0.75 + 0.84 * Math.sin(up), out.z * 0.74 * Math.cos(up));
    face.push(strand(scene, from, out, 0.7 + r() * 1.0, r));
  }
  const skull = merge(face, "cyclops head", mat);
  skull.parent = head;

  // ---- the eyelid: half a shell round the eye, tilted back when open and down over it for the blink ---------------
  const lid = paint(MeshBuilder.CreateSphere("cyclops lid", { diameter: EYE.d + 0.07, segments: 14, slice: 0.5 }, scene), SKIN_DARK);
  lid.material = mat; lid.isPickable = false; lid.receiveShadows = true;
  lid.parent = head; lid.position.set(0, EYE.y, EYE.z);
  const OPEN = -0.5, SHUT = Math.PI / 2 + 0.25;
  lid.rotation.x = OPEN;

  root.setEnabled(false);
  return {
    place(x: number, y: number, z: number, yaw: number) { root.position.set(x, y, z); root.rotation.y = yaw; },
    /** The body's lean while it stands: a slow sway. */
    lean(x: number, z: number) { root.rotation.x = x; root.rotation.z = z; },
    turn(yaw: number) { head.rotation.y = yaw; },
    lid(shut: number) { lid.rotation.x = OPEN + (SHUT - OPEN) * shut; },
    show(on: boolean) { root.setEnabled(on); },
    get shown() { return root.isEnabled(); },
  };
}
