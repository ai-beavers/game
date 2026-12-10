// The race's buoys: the models of a ring buoy and a start buoy, each one merged mesh drawn as instances on the pond.
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";

/** Parts made into one mesh of several materials, for instances. */
function merge(parts: Mesh[], name: string) {
  for (const p of parts) p.receiveShadows = true;
  const mesh = Mesh.MergeMeshes(parts, true, true, undefined, false, true)!;
  mesh.name = name; mesh.receiveShadows = true; mesh.isPickable = false;
  mesh.isVisible = false; // the template: only its instances are drawn
  return mesh;
}

/** A buoy of the ring: a round red float half in the water, a cream band and a little red top. Its origin on the
 *  water line. */
export function buildFloat(scene: Scene, red: Material, cream: Material) {
  const body = MeshBuilder.CreateSphere("buoy body", { diameter: 0.34, segments: 10 }, scene);
  body.scaling.y = 0.75; body.material = red; body.bakeCurrentTransformIntoVertices();
  const band = MeshBuilder.CreateCylinder("buoy band", { diameter: 0.33, height: 0.05, tessellation: 16 }, scene);
  band.position.y = 0.06; band.material = cream;
  const top = MeshBuilder.CreateCylinder("buoy top", { diameterTop: 0.03, diameterBottom: 0.1, height: 0.16, tessellation: 10 }, scene);
  top.position.y = 0.18; top.material = red;
  return merge([body, band, top], "buoy");
}

/** A start buoy: a taller post striped cream and red over a float, so the start line stands out. */
export function buildPost(scene: Scene, red: Material, cream: Material) {
  const body = MeshBuilder.CreateSphere("start buoy body", { diameter: 0.4, segments: 10 }, scene);
  body.scaling.y = 0.7; body.material = cream; body.bakeCurrentTransformIntoVertices();
  const parts = [body];
  for (let k = 0; k < 4; k++) {
    const stripe = MeshBuilder.CreateCylinder("start buoy stripe", { diameter: 0.09 - k * 0.008, height: 0.14, tessellation: 10 }, scene);
    stripe.position.y = 0.12 + k * 0.14; stripe.material = k % 2 ? cream : red;
    parts.push(stripe);
  }
  const cap = MeshBuilder.CreateSphere("start buoy cap", { diameter: 0.1, segments: 8 }, scene);
  cap.position.y = 0.64; cap.material = red; // sunk 2 cm into the top stripe (it ends at 0.61): no seam shows
  parts.push(cap);
  return merge(parts, "start buoy");
}
