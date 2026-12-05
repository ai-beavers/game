// The real player on the real ground colliders, picking up sticks: E picks up only a stick that lies in the world. A
// stick in another beaver's paw is out of the world (net/things.ts hold: its body disabled, its node a child of that
// paw), and its node's position is then the paw's, near 0, 0, 0, not a place in the world (issue 207: by the spawn,
// with a bot carrying a stick, E offered "Pick up stick" over the world's middle and picked up nothing).
// bun test src/player/pickup
import { beforeAll, expect, test } from "bun:test";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import { box, createPhysics, enable, loadHavok, LOOSE, PhysicsMotionType } from "../physics.ts";
import type { Stage } from "../engine.ts";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Stick } from "../contracts.ts";
import { groundAt, groundColliders, WATER_LEVEL } from "../world/terrain.ts";
import { createPlayerControls } from "./index.ts";
import type { Input } from "./input.ts";

const dt = 1 / 60;

let havok: Awaited<ReturnType<typeof loadHavok>>;
beforeAll(async () => {
  havok = await loadHavok();
  const g = globalThis as unknown as { window?: EventTarget };
  g.window ??= new EventTarget(); // the keyboard and the camera listen on it
});

/** The player on the ground at x, z facing north (+z), with a paw; sticks to make; E pressed by press(). */
function setUp(x: number, z: number) {
  const engine = new NullEngine(), scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const physics = createPhysics(scene, havok);
  groundColliders(physics, scene);
  scene.metadata = { water: { level: WATER_LEVEL } };
  const camera = new FreeCamera("follow", new Vector3(0, 2, 0), scene);
  const stage = { engine, scene, camera, physics, canvas: new EventTarget(), paused: false, timeScale: 1, bind() {}, unbind() {} } as unknown as Stage;
  const sticks: Stick[] = [];
  const stick = (at: Vector3) => {
    const node = new TransformNode("loose", scene);
    node.position.copyFrom(at);
    const body = physics.body(node, PhysicsMotionType.DYNAMIC, box(scene, 0.4, 0.03, 0.03), LOOSE, 0.9);
    const made = { mesh: node as unknown as Mesh, body };
    sticks.push(made);
    return made;
  };
  const player = createPlayerControls(stage, { spawn: new Vector3(x, groundAt(x, z), z), hand: new TransformNode("hand", scene), sticks, waterLevel: WATER_LEVEL });
  player.teleport(x, groundAt(x, z), z, 0);
  let act = false;
  player.keys.add({ read(into: Input) { into.act = act; return into; } });
  const run = (seconds: number) => { for (let t = 0; t < seconds; t += dt) { player.step(dt); physics.step(dt); } };
  run(0.5);
  const press = () => { act = true; run(0.15); act = false; };
  return { scene, player, stick, run, press };
}

/** A stick another beaver carries, as net/things.ts hold() leaves it: out of the world, in that beaver's paw, its
 *  node at the paw's own small offset (measured in the game: about -0.03, -0.03, 0.08). */
function inAnotherPaw(scene: Scene, stick: Stick) {
  enable(stick.body, false);
  const paw = new TransformNode("their paw", scene);
  paw.position.set(9, 1, 9);
  stick.mesh.parent = paw;
  stick.mesh.position.set(-0.03, -0.03, 0.08);
}

test("a stick in another beaver's paw is not offered, and E there picks up nothing", () => {
  // In front of the feet (REACH 0.6 m north) lies the world's middle, where that paw's offset reads as a place.
  const { scene, player, stick, run, press } = setUp(0, -0.6);
  inAnotherPaw(scene, stick(new Vector3(0, 0.1, 0)));
  expect(player.offer()?.action).not.toBe("pickup");
  press();
  run(1);
  expect(player.motion.action).toBe("none");
  expect(player.carrying).toBeUndefined();
});

test("a stick lying in front of it is offered and picked up", () => {
  const { player, stick, run, press } = setUp(0, -0.6);
  const lying = stick(new Vector3(0, groundAt(0, 0) + 0.05, 0));
  run(0.3);
  expect(player.offer()?.action).toBe("pickup");
  press();
  run(1);
  expect(player.carrying).toBe(lying);
});
