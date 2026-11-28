// The Trampoline (a viewer's wish: "jump on trampoline"): a round trampoline in the flat meadow east of the spawn,
// south of the pond. Its mat is higher than the beaver steps up, so it gets on with a jump. Every landing on the mat
// springs it back up (Player.bounce): by itself a little lower each time until it stands still, and higher each time
// while Space pushes into the mat as it lands (held, or pressed just before), up to MAX_RISE over the mat (rules.ts).
// Off the edge it falls to the grass as from any height.
//
//   import { create as trampoline } from "./features/trampoline/index.ts";
//
// The mat dips under each landing and springs back. Event bounce (the boing). Nothing is sent or saved: every page
// has the same trampoline where it stands; others see the beaver go up and down.
//
// Debug, for bun shot --eval (window.trampoline): trampoline.place (its middle, radius, mat height) · .bounces (how many
// since the page loaded) · .top (m over the mat the feet got to since the last bounce began) · .on (the feet on the
// mat) · .at() (stands beside it, facing it).
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { Stage } from "../../engine.ts";
import type { CreateFeature } from "../../game.ts";
import { cylinder } from "../../physics.ts";
import { material } from "../../world/models.ts";
import { newMat, onMat, stepMat, TRAMPOLINE } from "./rules.ts";

const { x: X, z: Z, radius: RADIUS, top: TOP } = TRAMPOLINE;
const MAT = RADIUS - 0.17, LEGS = 6, SPRINGS = 24;
/** m the mat dips at most under a landing, and how fast it springs back (1/s) and swings (rad/s). */
const DIP = 0.14, SETTLE = 7, SWING = 26;
/** m from the frame the beaver stands when sent beside it (at()). */
const BESIDE = 1.6;

function build(stage: Stage, ground: number) {
  const { scene } = stage;
  const node = new TransformNode("trampoline", scene);
  node.position.set(X, ground, Z);
  const metal: Mesh[] = [];
  const frame = MeshBuilder.CreateTorus("trampoline-frame", { diameter: 2 * RADIUS, thickness: 0.05, tessellation: 40 }, scene);
  frame.position.y = TOP - 0.05;
  metal.push(frame);
  for (let i = 0; i < LEGS; i++) {
    const a = (i / LEGS) * Math.PI * 2, leg = MeshBuilder.CreateCylinder("trampoline-leg", { height: TOP + 0.02, diameter: 0.045, tessellation: 6 }, scene);
    leg.position.set(Math.sin(a) * RADIUS * 0.97, (TOP - 0.03) / 2, Math.cos(a) * RADIUS * 0.97);
    metal.push(leg);
  }
  for (let i = 0; i < SPRINGS; i++) { // from the frame in to the mat's edge, under the pad
    const a = (i / SPRINGS) * Math.PI * 2, spring = MeshBuilder.CreateCylinder("trampoline-spring", { height: RADIUS - MAT, diameter: 0.018, tessellation: 5 }, scene);
    const r = (RADIUS + MAT) / 2;
    spring.position.set(Math.sin(a) * r, TOP - 0.06, Math.cos(a) * r);
    spring.rotation.set(Math.PI / 2, a, 0);
    metal.push(spring);
  }
  const steel = Mesh.MergeMeshes(metal, true)!;
  steel.name = "trampoline-metal"; steel.material = material(scene, "trampoline-metal", 0x8a9098); steel.parent = node;

  // The pad over the springs: a flat ring of soft blue round the mat.
  const pad = MeshBuilder.CreateTorus("trampoline-pad", { diameter: RADIUS + MAT, thickness: RADIUS - MAT + 0.04, tessellation: 40 }, scene);
  pad.scaling.y = 0.18;
  pad.position.y = TOP - 0.02;
  pad.material = material(scene, "trampoline-pad", 0x2f7fd0); pad.parent = node;

  const mat = MeshBuilder.CreateDisc("trampoline-mat", { radius: MAT + 0.02, tessellation: 40 }, scene);
  mat.rotation.x = Math.PI / 2; // facing up
  mat.material = material(scene, "trampoline-mat", 0x1c2128); mat.parent = node;
  for (const m of [steel, pad, mat]) { m.isPickable = false; m.receiveShadows = true; }

  // Solid from the ground to the mat: the beaver walks round it or jumps up onto it.
  stage.physics.fixed(cylinder(scene, TOP / 2, RADIUS + 0.03, { x: X, y: ground + TOP / 2, z: Z }), undefined, 0.6);
  return { mat };
}

export const create: CreateFeature = (game) => {
  const { stage, world, player, events } = game;
  const ground = world.heightAt(X, Z);
  const { mat } = build(stage, ground);
  const state = newMat();
  let bounces = 0, top = 0, dip = 0, swing = 0, standing = false;

  Object.assign(window, {
    trampoline: {
      place: { ...TRAMPOLINE },
      get bounces() { return bounces; },
      get top() { return top; },
      get on() { return standing; },
      at() {
        const x = X - RADIUS - BESIDE, z = Z, facing = Math.PI / 2;
        player.teleport(x, world.heightAt(x, z), z, facing);
        player.camera.yaw = facing + Math.PI;
        return { at: [x, z] };
      },
    },
  });

  return {
    step(dt) {
      const feet = player.feet, grounded = player.motion.grounded && !player.afloat && !player.riding;
      standing = grounded && onMat(feet, ground);
      top = Math.max(top, feet.y - ground - TOP);
      const bounce = stepMat(state, dt, { feet: feet.y, grounded, onMat: standing, jump: !!player.input.jump });
      // Busy with an action the player takes no bounce (Player.bounce): no boing, no bounce counted then.
      if (!bounce || player.motion.action !== "none") return;
      player.bounce(bounce.rise);
      bounces++;
      top = 0;
      dip = Math.min(DIP, 0.04 + bounce.fallen * 0.05); swing = 0;
      events.emit("bounce", { place: new Vector3(feet.x, feet.y, feet.z), rise: bounce.rise, pushed: bounce.pushed });
    },
    update(dt) {
      if (stage.paused) return;
      swing += SWING * dt;
      dip *= Math.exp(-SETTLE * dt);
      const sag = standing ? 0.03 : 0; // the beaver's weight on it
      mat.position.y = TOP - 0.03 - sag - dip * Math.max(0, Math.cos(swing));
    },
  };
};
