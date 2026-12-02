// The real player on the real ground colliders, on an air ride (src/features/plane: the Plane carries it): it sits,
// takes no move keys and no gravity and goes where it is carried; off the ride it walks and falls again. Only what a
// player sees: where the beaver is, which way it faces, how it sits. bun test src/player/air
import { beforeAll, expect, test } from "bun:test";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Scene } from "@babylonjs/core/scene.js";
import { createPhysics, loadHavok } from "../physics.ts";
import type { Stage } from "../engine.ts";
import { groundAt, groundColliders, WATER_LEVEL } from "../world/terrain.ts";
import { createPlayerControls } from "./index.ts";
import type { Input } from "./input.ts";

const dt = 1 / 60;
/** Open meadow east of the pond. */
const AT = { x: 16, z: 5 };

let havok: Awaited<ReturnType<typeof loadHavok>>;
beforeAll(async () => {
  havok = await loadHavok();
  const g = globalThis as unknown as { window?: EventTarget };
  g.window ??= new EventTarget(); // the keyboard and the camera listen on it
});

/** The player on the meadow, the move keys held forward and Space and the run key pressed all the time. */
function setUp() {
  const engine = new NullEngine(), scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const physics = createPhysics(scene, havok);
  groundColliders(physics, scene);
  scene.metadata = { water: { level: WATER_LEVEL } };
  const camera = new FreeCamera("follow", new Vector3(0, 2, 0), scene);
  const stage = { engine, scene, camera, physics, canvas: new EventTarget(), paused: false, timeScale: 1, bind() {}, unbind() {} } as unknown as Stage;
  const player = createPlayerControls(stage, { spawn: new Vector3(AT.x, groundAt(AT.x, AT.z), AT.z), waterLevel: WATER_LEVEL });
  physics.step(dt);
  let keys = false;
  player.keys.add({ read(into: Input) { if (keys) { into.move.y = 1; into.run = 1; into.jump = true; } return into; } });
  const run = (seconds: number, every?: (t: number) => void) => {
    for (let t = 0; t < seconds; t += dt) { every?.(t); player.step(dt); physics.step(dt); }
  };
  run(0.5);
  return { player, run, press: (on: boolean) => { keys = on; } };
}

test("on an air ride it sits where it is carried: no move keys, no gravity, nothing in the way", () => {
  const { player, run, press } = setUp();
  const ground = groundAt(AT.x, AT.z), walked = player.motion.distance;
  player.ride({ on: "air" });
  press(true);
  // Carried up and along, as a Plane climbing away would.
  run(2, (t) => player.carry(AT.x - 3 * t, ground + 0.4 + 4 * t, AT.z + t, 1.2));
  const last = { x: AT.x - 3 * (2 - dt), y: ground + 0.4 + 4 * (2 - dt), z: AT.z + (2 - dt) };
  expect(player.riding).toBe(true);
  expect(Math.hypot(player.feet.x - last.x, player.feet.y - last.y, player.feet.z - last.z)).toBeLessThan(0.15);
  expect(player.facing).toBeCloseTo(1.2, 5);
  expect(player.motion.low).toBe("sit");
  expect(player.motion.paddle).toBeUndefined();
  expect(player.motion.glide).toBeUndefined();
  expect(player.motion.distance).toBe(walked); // no stride
  expect(player.offer()).toBeUndefined(); // nothing offers anything here: E does nothing
  // Left where it was last carried: it hangs there, keys held, and does not fall.
  const held = player.feet.clone();
  run(1);
  expect(Vector3.Distance(player.feet, held)).toBeLessThan(1e-6);
  expect(player.facing).toBeCloseTo(1.2, 5);
});

test("off an air ride it walks and falls as ever", () => {
  const { player, run, press } = setUp();
  const ground = groundAt(AT.x, AT.z);
  player.ride({ on: "air" });
  run(0.2, () => player.carry(AT.x, ground + 0.4, AT.z, -Math.PI / 2));
  player.ride(undefined);
  player.carry(AT.x, ground + 5, AT.z, 0); // off the ride: does nothing
  run(0.3);
  expect(player.riding).toBe(false);
  expect(player.feet.y - groundAt(player.feet.x, player.feet.z)).toBeLessThan(0.1);
  expect(player.motion.low).toBeUndefined();
  const from = player.feet.clone();
  press(true);
  run(1);
  expect(Math.hypot(player.feet.x - from.x, player.feet.z - from.z)).toBeGreaterThan(1);
});

test("a teleport ends the air ride", () => {
  const { player, run } = setUp();
  player.ride({ on: "air" });
  run(0.2, () => player.carry(AT.x, groundAt(AT.x, AT.z) + 3, AT.z, 0));
  player.teleport(AT.x + 1, groundAt(AT.x + 1, AT.z), AT.z);
  expect(player.riding).toBe(false);
  run(0.3);
  expect(player.feet.y - groundAt(player.feet.x, player.feet.z)).toBeLessThan(0.1);
});
