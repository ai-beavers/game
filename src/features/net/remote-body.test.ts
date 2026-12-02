// Another player's beaver as the physics sees it (remote-body.ts): its capsule stands where the beaver is drawn.
import { expect, test } from "bun:test";
import { headless } from "../../physics.testkit.ts";
import { ALL } from "../../physics.ts";
import { RADIUS } from "../../player/index.ts";
import { remoteBody } from "./remote-body.ts";

/** Where a ray across the ground at the capsule's height, along x through z, first meets something; undefined: nothing. */
const across = (physics: Awaited<ReturnType<typeof headless>>["physics"], z: number) =>
  physics.ray({ x: -20, y: 0.4, z }, { x: 1, y: 0, z: 0 }, 40, ALL)?.point.x;

for (const steps of [1, 4, 24]) // physics steps a picture holds: real time, the fast tour, the fast tour on a loaded machine
  test(`a beaver that walked and stopped is met where it is drawn, ${steps} physics steps a picture`, async () => {
    const { scene, physics } = await headless();
    const capsule = remoteBody(physics, scene);
    // It walks 4 m along x at 1.5 m/s, its middle 0.4 m up, the picture moved once for every `steps` steps; then it stands.
    const dt = steps / 60;
    for (let t = 0, x = 0; t < 8; t += dt) {
      x = Math.min(4, x + 1.5 * dt);
      capsule.at({ x, y: 0.4, z: 2 });
      for (let k = 0; k < steps; k++) physics.step(1 / 60);
    }
    const hit = across(physics, 2);
    expect(hit).toBeDefined();
    expect(hit!).toBeCloseTo(4 - RADIUS, 1); // its near side, a radius before its middle
    expect(capsule.body!.transformNode.position.x).toBeCloseTo(4, 2);
  });
