// The Motorbike's look: a small motorbike the beaver's size, made in code in the plain materials of the other props,
// drawn under every beaver whose Motion says it rides one (Motion.bike): the player's own and other players'.
//
//   const bikes = motorbikes(scene, heightAt);     the template, one mesh per material, never drawn itself: one per
//                                                  scene, the same for every caller
//   const bike = bikes.under(node);                per beaver: its own instances, parented to the beaver's feet node
//   bike.update(motion);                           each picture: shown while motion.bike, pitched to the ground
//   bike.dispose();
//
// Its origin is at the beaver's feet on it (the pegs), +z to its front. The wheels stand HOVER m lower, on the ground.
import type { Scene } from "@babylonjs/core/scene.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Motion } from "../../contracts.ts";
import { instance, material, mergeStatic } from "../../world/models.ts";

/** m the beaver's feet (on the pegs) ride over the ground: the land ride's hover. The wheels' axles are there too. */
export const HOVER = 0.12;
/** m: the wheels' radius, how far the axles are ahead of and behind the feet. */
const WHEEL = 0.12, AXLE = 0.3;
/** rad the Motorbike tips at most to follow the ground up or down a slope under it. */
const TIP = 0.3;

export type HeightAt = (x: number, z: number) => number;

const made = new WeakMap<Scene, ReturnType<typeof make>>();
export const motorbikes = (scene: Scene, heightAt: HeightAt) => made.get(scene) ?? made.set(scene, make(scene, heightAt)).get(scene)!;

function make(scene: Scene, heightAt: HeightAt) {
  const template = build(scene);
  template.setEnabled(false);
  return {
    under(node: TransformNode) {
      const bike = instance(template, "motorbike", node);
      bike.rotationQuaternion = null;
      bike.setEnabled(false);
      let shown = false;
      return {
        get shown() { return shown; },
        update(motion: Motion) {
          shown = !!motion.bike;
          bike.setEnabled(shown);
          if (!shown) return;
          // Nose up a rise, down a fall: the ground under the front wheel against the one under the back.
          const { x, z } = node.position, f = node.rotation.y, dx = Math.sin(f) * AXLE, dz = Math.cos(f) * AXLE;
          const rise = heightAt(x + dx, z + dz) - heightAt(x - dx, z - dz);
          bike.rotation.x = -Math.max(-TIP, Math.min(TIP, Math.atan2(rise, 2 * AXLE)));
        },
        dispose() { bike.dispose(false, false); },
      };
    },
  };
}
export type Motorbikes = ReturnType<typeof motorbikes>;

/** The Motorbike, made in code: two wheels, a dark frame with the engine under it, a red tank and rear mudguard, a
 *  seat, the fork and handlebars, pegs for the feet and a round headlight that does not light up. One mesh per
 *  material. */
function build(scene: Scene) {
  const root = new TransformNode("motorbike template", scene);
  const paint = material(scene, "motorbike paint", 0xb3332b), frame = material(scene, "motorbike frame", 0x2e2e30);
  const tyre = material(scene, "motorbike tyre", 0x151515), metal = material(scene, "motorbike metal", 0xa4a6a8);
  const seat = material(scene, "motorbike seat", 0x3b2a1f), lamp = material(scene, "motorbike lamp", 0xf3edd2);
  metal.specularColor.setAll(0.5);
  const parts: Mesh[] = [];
  const part = (mesh: Mesh, mat: typeof paint, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    mesh.material = mat;
    mesh.parent = root; // a part alone in its material stays as it is: under the template too
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    parts.push(mesh);
    return mesh;
  };
  const box = (name: string, width: number, height: number, depth: number) => MeshBuilder.CreateBox(`motorbike ${name}`, { width, height, depth }, scene);
  const rod = (name: string, diameter: number, height: number) => MeshBuilder.CreateCylinder(`motorbike ${name}`, { diameter, height, tessellation: 10 }, scene);
  for (const z of [-AXLE, AXLE]) {
    part(MeshBuilder.CreateTorus("motorbike tyre", { diameter: 2 * WHEEL - 0.04, thickness: 0.045, tessellation: 20 }, scene), tyre, 0, 0, z, 0, 0, Math.PI / 2);
    part(rod("hub", 0.07, 0.05), metal, 0, 0, z, 0, 0, Math.PI / 2);
    for (const a of [0, Math.PI / 3, -Math.PI / 3]) part(box("spoke", 0.012, 2 * WHEEL - 0.06, 0.012), metal, 0, 0, z, a);
  }
  // The frame: a low beam from the back wheel to the steering head, the engine under the seat and tank.
  part(box("beam", 0.05, 0.04, 0.5), frame, 0, 0.07, -0.02, -0.12);
  part(box("engine", 0.11, 0.1, 0.17), frame, 0, -0.02, 0.03);
  part(rod("exhaust", 0.035, 0.36), metal, -0.08, -0.03, -0.14, Math.PI / 2 - 0.12);
  part(box("swingarm", 0.04, 0.03, 0.3), frame, 0.045, 0.01, -0.16, 0.12);
  // Tank between the knees, seat under the hips, a mudguard over the back wheel.
  part(MeshBuilder.CreateSphere("motorbike tank", { diameterX: 0.13, diameterY: 0.1, diameterZ: 0.22, segments: 8 }, scene), paint, 0, 0.12, 0.13);
  part(box("seat", 0.13, 0.04, 0.24), seat, 0, 0.08, -0.1);
  part(box("mudguard", 0.07, 0.015, 0.2), paint, 0, WHEEL + 0.04, -AXLE - 0.02, -0.25);
  part(box("mudguard", 0.07, 0.015, 0.16), paint, 0, WHEEL + 0.03, AXLE + 0.01, 0.3);
  // The fork from the front axle up to the handlebars, leaning back; the bar across with its grips.
  for (const x of [-0.04, 0.04]) part(rod("fork", 0.022, 0.39), metal, x, 0.19, 0.265, -0.18);
  part(rod("bar", 0.02, 0.36), metal, 0, 0.38, 0.23, 0, 0, Math.PI / 2);
  for (const x of [-0.16, 0.16]) part(rod("grip", 0.03, 0.07), tyre, x, 0.38, 0.23, 0, 0, Math.PI / 2);
  // A round headlight in front of the bar: a shape only, it lights nothing.
  part(rod("lamp housing", 0.08, 0.04), frame, 0, 0.3, 0.29, Math.PI / 2);
  part(MeshBuilder.CreateSphere("motorbike lamp", { diameterX: 0.07, diameterY: 0.07, diameterZ: 0.03, segments: 8 }, scene), lamp, 0, 0.3, 0.312);
  // Pegs for the feet either side, at the feet.
  part(rod("pegs", 0.025, 0.34), metal, 0, 0.0, 0.03, 0, 0, Math.PI / 2);
  mergeStatic(parts, root);
  return root;
}
