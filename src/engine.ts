import "@babylonjs/core/Meshes/thinInstanceMesh.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine.js";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Scene } from "@babylonjs/core/scene.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { AdvancedDynamicTexture } from "@babylonjs/gui/2D/advancedDynamicTexture.js";
import { PhysicsViewer } from "@babylonjs/core/Debug/physicsViewer.js";
import { createPhysics, loadHavok, type PhysicsBody } from "./physics.ts";
import { sendChanges } from "./hud-upload.ts";

export const STEP = 1 / 60;

/** Pictures a second the address limits drawing to: 24 with `fps=24` (the stream's views), 0 for no limit. */
export const pictureCap = () => new URLSearchParams(location.search).get("fps") === "24" ? 24 : 0;

/** The WebGL2 engine; with `engine=webgpu` in the address Babylon's WebGPU engine, a trial to be measured on a phone. */
async function createEngine(canvas: HTMLCanvasElement): Promise<AbstractEngine> {
  if (new URLSearchParams(location.search).get("engine") === "webgpu") {
    const { createWebGPU } = await import("./webgpu.ts");
    const engine = await createWebGPU(canvas);
    if (engine) return engine;
    console.warn("engine=webgpu: this browser has no WebGPU, the game runs on WebGL2.");
  }
  return new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: true });
}

export async function start(canvas: HTMLCanvasElement) {
  const engine = await createEngine(canvas);
  engine.setHardwareScalingLevel(1 / Math.min(devicePixelRatio, 2));
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.metadata = {};
  const camera = new FreeCamera("follow", new Vector3(3, 2, 5), scene);
  camera.inputs.clear();
  camera.minZ = 0.05;
  camera.maxZ = 400;
  camera.fov = Math.PI / 4;
  camera.setTarget(new Vector3(0, 0.5, 0));
  const physics = createPhysics(scene, await loadHavok());
  const hud = AdvancedDynamicTexture.CreateFullscreenUI("hud", true, scene);
  sendChanges(hud, engine);
  // The loose things (sticks, logs, crates), each a dynamic body on its node, while it lies in the world.
  const bound = new Map<TransformNode, PhysicsBody>();
  const observer = new ResizeObserver(() => engine.resize());
  observer.observe(canvas);
  scene.onDisposeObservable.add(() => observer.disconnect());
  return {
    engine, canvas, scene, camera, physics, bound, hud, paused: false, timeScale: 1,
    draw: () => scene.render(),
    bind(object: TransformNode, body: PhysicsBody) { bound.set(object, body); },
    unbind(object: TransformNode) { bound.delete(object); },
  };
}

export type Stage = Awaited<ReturnType<typeof start>>;

export function run(stage: Stage, fixed: (dt: number) => void, frame: (dt: number, alpha: number) => void) {
  // ?debug: every body's colliders, drawn by Babylon's physics viewer (bodies made later are added as they come).
  const viewer = new URLSearchParams(location.search).has("debug") ? new PhysicsViewer(stage.scene) : undefined;
  const shown = new Set<PhysicsBody>();
  // Limit only the picture: engine.maxFPS also throttles input and the tour's short waits.
  const cap = pictureCap(), pictureInterval = cap ? 1000 / cap : 0; // ms
  // A picture is due at each deadline, a picture period apart. A callback up to a quarter period early still counts, so a
  // 24 Hz display that arrives a little early or late gets every picture; advancing the deadline by one period (not to
  // the callback's time) keeps a faster display at 24 a second on average.
  const early = pictureInterval / 4;
  let last = performance.now(), owed = 0, frames = 0;
  let due = last + pictureInterval;
  stage.engine.runRenderLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000) * stage.timeScale;
    last = now;
    if (stage.paused) owed = 0;
    else for (owed += dt; owed >= STEP; owed -= STEP) { fixed(STEP); stage.physics.step(STEP); }
    if (viewer) for (const body of stage.physics.bodies()) if (!shown.has(body)) { shown.add(body); viewer.showBody(body); }
    frame(dt, owed / STEP);
    if (!pictureInterval || now >= due - early) {
      due += pictureInterval;
      if (due <= now) due = now + pictureInterval; // a whole period missed (a stall, a hidden tab): no burst to catch up
      stage.draw();
      if (++frames === 5) document.title = "ready";
    }
  });
}
