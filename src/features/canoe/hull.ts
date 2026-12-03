// The canoe's hull, made in code, with a dry inside: the player's canoe (index.ts) and the Canoe elephant's
// (src/features/life) are both this one.
//
//   const hull = buildHull(scene);   hull.position / hull.rotation: its origin on the water line amidships, +z the bow
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { material } from "../../world/models.ts";
import { HULL } from "./place.ts";

/** The hull, made in code (named `name`, painted `paint`): a pointed wooden shell open at the top (one ribbon from bow to stern, each cross-section
 *  round from gunwale to keel), two thwarts across, a gunwale rim. Its origin lies on the water line amidships, +z to
 *  the bow. */
export function buildHull(scene: Scene, name = "canoe", paint = { wood: 0x9a5a2c, rim: 0x5c3418, thwart: 0xc08850 }) {
  const root = new TransformNode(name, scene);
  root.rotationQuaternion = null;
  const wood = material(scene, name + " wood", paint.wood), rim = material(scene, name + " rim", paint.rim), light = material(scene, name + " thwart", paint.thwart);
  const L = HULL.length / 2, sections = 24, around = 12;
  const halfBeam = (u: number) => HULL.beam / 2 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.4)), 0.55);
  const keelAt = (u: number) => -HULL.keel + 0.05 * u * u; // a little rocker: the ends ride up
  const gunwaleAt = (u: number) => 0.15 + 0.1 * Math.pow(Math.abs(u), 4); // the sheer sweeps up to bow and stern
  const paths: Vector3[][] = [];
  for (let i = 0; i <= sections; i++) {
    const u = -1 + 2 * i / sections, w = halfBeam(u), k = keelAt(u), g = gunwaleAt(u), path: Vector3[] = [];
    for (let j = 0; j <= around; j++) {
      const a = -Math.PI / 2 + Math.PI * j / around;
      path.push(new Vector3(w * Math.sin(a), k + (g - k) * (1 - Math.pow(Math.cos(a), 0.7)), u * L));
    }
    paths.push(path);
  }
  const shell = MeshBuilder.CreateRibbon(name + " hull", { pathArray: paths, sideOrientation: Mesh.DOUBLESIDE }, scene);
  shell.material = wood;
  const part = (mesh: Mesh) => { mesh.parent = root; mesh.receiveShadows = true; mesh.isPickable = false; return mesh; };
  part(shell);
  // The rim along both gunwales: thin tubes on the top edge.
  for (const side of [-1, 1]) {
    const edge = paths.map((p) => side < 0 ? p[0]! : p[around]!);
    part(MeshBuilder.CreateTube(name + " gunwale", { path: edge, radius: 0.018, tessellation: 6 }, scene)).material = rim;
  }
  for (const z of [0.5, -0.62]) {
    const u = z / L, thwart = part(MeshBuilder.CreateBox(name + " thwart", { width: halfBeam(u) * 2 - 0.02, height: 0.025, depth: 0.09 }, scene));
    thwart.position.set(0, gunwaleAt(u) - 0.04, z);
    thwart.material = light;
  }
  // Dry inside: the pond is one sheet through everything, and would fill the hull below the water line. An unseen lid
  // across the hull at the water line, drawn after the hull and before the pond (alphaIndex 0, the pond's is 1), keeps
  // its depth there, so the pond is not drawn in the hull. A little above the line: the hull rocks.
  const LID = 0.02, waterline = (u: number) => { // half the hull's width at height LID, from the cross-section above
    const k = keelAt(u), t = (LID - k) / (gunwaleAt(u) - k);
    return t >= 1 ? 0 : halfBeam(u) * Math.sin(Math.acos(Math.pow(1 - t, 1 / 0.7))) * 0.97;
  };
  const sides = [-1, 1].map((s) => Array.from({ length: sections + 1 }, (_, i) => { const u = -1 + 2 * i / sections; return new Vector3(s * waterline(u), LID, u * L); }));
  const lid = MeshBuilder.CreateRibbon(name + " lid", { pathArray: sides, sideOrientation: Mesh.DOUBLESIDE }, scene);
  const unseen = new StandardMaterial(name + " lid", scene);
  unseen.disableColorWrite = true;
  unseen.forceDepthWrite = true;
  unseen.alpha = 0.99; // in the transparent pass, sorted by alphaIndex
  lid.material = unseen;
  lid.alphaIndex = 0;
  lid.parent = root;
  lid.isPickable = false; // receives no shadows, so it throws none (src/light.ts)
  return root;
}
