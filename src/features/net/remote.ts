// Another player's beaver: a real beaver (loadBeaver) with its own animator, moved smoothly between the updates
// its player sends, so it walks, runs, jumps, swims, sits, crawls, carries, gnaws and slaps its tail as it does on its own screen; at night
// it carries a lantern, dark when its player switched it off (src/features/lantern/remote.ts).
//
//   const remote = createRemote(stage, id, name, lanterns);    starts loading the beaver; updates before it is ready are kept
//   remote.receive(state, now);                      on every "state" message
//   remote.update(dt);                               once a frame
//   remote.dispose();
//
// It is solid: a kinematic capsule as big as the player's, where it is drawn (remote-body.ts).
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { createAnimator } from "../../anim/index.ts";
import { coatOf, wear } from "../../beaver/coat.ts";
import { loadBeaver } from "../../beaver/index.ts";
import type { Beaver } from "../../contracts.ts";
import type { Stage } from "../../engine.ts";
import { HEIGHT } from "../../player/index.ts";
import { remoteBody } from "./remote-body.ts";
import { newMotion, slapHits } from "../../player/state.ts";
import type { Game } from "../../game.ts";
import type { RemoteLanterns } from "../lantern/remote.ts";
import { unpackMotion } from "./protocol.ts";
import { doing as doingOf } from "./tags.ts";
import { DELAY, Track } from "./track.ts";

// The sample is feet x y z, facing, then the 16 packed Motion numbers (protocol.ts): grounded, action, carrying,
// low (sitting, crawling) and the lantern switched off jump from one value to the next instead of blending; actionProgress blends only within one action (the tail slap's
// is action "none"'s, and must not run up from a gnaw's).
const FACING = 3, MOTION_AT = 4;
const STEPS = [3, 9, 11, 14, 15].map((i) => i + MOTION_AT), FOLLOWS = { [10 + MOTION_AT]: 9 + MOTION_AT };
const LIFT = HEIGHT / 2 + 0.02; // feet to the capsule's middle, with the player's gap to the ground
const CLOCK = 13, HOLD = 1500; // the Motion's time in the packed list; ms a short action (a build) stays on its tag

export function createRemote(stage: Stage, id: number, name: string, lanterns: RemoteLanterns) {
  const node = new TransformNode("net-remote", stage.scene);
  node.setEnabled(false);
  const track = new Track({ angles: [FACING], steps: STEPS, follows: FOLLOWS }), animator = createAnimator(), motion = newMotion();
  const sample: number[] = [], motionValues: number[] = [];
  let before = { ...motion };
  let lantern: ReturnType<RemoteLanterns["carry"]> | undefined;
  let beaver: Beaver | undefined, disposed = false, carry = -1;
  const capsule = remoteBody(stage.physics, stage.scene);
  let clock = -1, ticked = performance.now(), doing = "", since = 0;
  const ready = loadBeaver(stage.scene).then((b) => {
    if (disposed) { b.root.dispose(false, true); return undefined; }
    beaver = b;
    wear(b, coatOf(name)); // its coat from its name, as on its own screen
    b.root.parent = node;
    lantern = lanterns.carry(b);
    return b;
  });

  return {
    id, node, ready,
    /** The name it is known by; a new one brings a new coat. */
    get name() { return name; },
    set name(value: string) {
      if (value === name) return;
      name = value;
      if (beaver) wear(beaver, coatOf(name));
    },
    /** The stick it holds, -1 for none, as its last update said. */
    get carry() { return carry; },
    set carry(value: number) { carry = value; },
    get beaver() { return beaver; },
    /** Where its feet are now on this screen. */
    get feet() { return node.position; },
    /** What it is busy with, for its tag (tags.ts doing): "" for nothing. */
    get doing() { return doing; },

    receive(p: [number, number, number], facing: number, packed: number[], now = performance.now()) {
      track.push(now, [...p, facing, ...packed]);
      if (packed[CLOCK] !== clock) { clock = packed[CLOCK]!; ticked = now; }
    },

    update(dt: number) {
      if (!track.samples.length) return;
      track.at(performance.now() - DELAY, sample);
      node.setEnabled(true);
      node.position.set(sample[0]!, sample[1]!, sample[2]!);
      node.rotation.set(0, sample[FACING]!, 0);
      capsule.at({ x: sample[0]!, y: sample[1]! + LIFT, z: sample[2]! });
      for (let i = MOTION_AT; i < sample.length; i++) motionValues[i - MOTION_AT] = sample[i]!;
      unpackMotion(motionValues, motion);
      // Its tail slap is heard and seen here too: sound, splash and animals listen to the same event as for our own.
      if (slapHits(before, motion)) (window as { game?: Game }).game?.events.emit("tailSlap", { place: node.position.clone(), water: motion.swimming >= 0.5, remote: true });
      before = { ...motion };
      const now = performance.now(), busy = doingOf(motion, now - ticked);
      if (busy || now - since > HOLD) { doing = busy; since = now; }
      if (!beaver) return;
      const pose = animator.pose(motion, dt); // always, so its blends go on while out of sight
      beaver.anger = motion.anger;
      beaver.pose(pose);
      beaver.update(dt);
      lantern?.update(motion, node.position); // below the paw as just posed
    },

    /** Its capsule, once it has been seen. */
    get body() { return capsule.body; },

    dispose() {
      disposed = true;
      lantern?.dispose();
      capsule.dispose();
      node.dispose(false, true);
    },
  };
}
export type Remote = ReturnType<typeof createRemote>;
