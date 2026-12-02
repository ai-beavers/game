// Running on all fours: with Shift held the beaver drops from walking upright onto its front paws and bounds along,
// long and low, as a beaver runs; let go of Shift and it rises onto its hind legs again.
//
// Run till tired: running takes stamina (src/player/stamina.ts). Run long enough and the beaver is tired and walks,
// Shift held or not; gnawing a tree brings it back faster than resting; the stamina bar shows only while it is not full.
// Its bites add up round after round: when its own fell the tree, it gnaws that tree into wood.
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Scalar } from "@babylonjs/core/Maths/math.scalar.js";
import { WALK_SPEED } from "../../../contracts.ts";
import { GNAW_RATE, REST_TIME } from "../../../player/stamina.ts";
import { GROUND, HEAVY, PhysicsShapeType, SOLID, ball, isEnabled } from "../../../physics.ts";
import { RADIUS } from "../../../player/index.ts";
import { live as standing } from "../../build/rules.ts";
import { REACH, SPOTS } from "../../mushrooms/rules.ts";
import { skip } from "../kit.ts";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Kit } from "../kit.ts";
import type { Station } from "../live.ts";

const LOWER = 0.15; // m the head must come down to count as on all fours
const LEG = 3; // m of each run out from the tree and back: short, so the tree is near when the beaver tires
const BRAKE = 0.6; // s for a tired beaver to slow from a run to a walk
const GNAW = 0.6; // s of gnawing measured: short, so the stamina is not full before it ends
// m from every mushroom spot (src/features/mushrooms) a place at the trunk must be: within REACH of one, E eats the
// mushroom instead of gnawing, and the beaver would go round the trunk for a place to gnaw while its stamina came back.
// The margin is toTree's near, and a little: where the feet stop.
const NEAR = 0.2; // m from a place at the trunk at which toTree's walk stops
const MUSHROOMS = REACH + NEAR + 0.1;
const clearOfMushrooms = (p: { x: number; z: number }) => SPOTS.every((s) => Math.hypot(p.x - s.x, p.z - s.z) > MUSHROOMS);
// m more than the beaver's width a straight way must have beside it: the beaver steers onto that line, it does not
// walk on it, and a trunk 1.5 cm beside the line held it up there until its stamina was back.
const LEEWAY = 0.1;

export const runOnAllFours = (kit: Kit): Station[] => {
  const { game, player, world, stage, beaver, live, wait, until, rest, walkTo, want, everyStep, build, needBuild, standingTrees, split, expect } = kit;
  const barShown = () => !!(window as { staminaBar?: { shown: boolean } }).staminaBar?.shown;
  /** m a bone is above the feet in this picture. */
  const above = (name: string) => {
    const bone = beaver.root.getDescendants(false, (n) => n.name === name)[0] as TransformNode | undefined;
    expect(!!bone, `the beaver has no ${name} bone`);
    bone!.computeWorldMatrix(true);
    return bone!.getAbsolutePosition().y - player.feet.y;
  };
  return [
    ["Run on all fours", async () => {
      if (player.afloat) await walkTo(world.spawn.x, world.spawn.z, { arrived: () => !player.afloat, limit: 40 });
      await rest(); // a run it means to make, on a full stamina whether the last one used it up or not
      expect(!player.afloat && player.motion.grounded, "wanted to start on land, still afloat or in the air");
      const head = above("head"), paw = above("hand_L");
      let low = Infinity, pawLow = Infinity, done = false;
      const running = () => {
        if (player.motion.speed > 1.7 && player.motion.grounded) { low = Math.min(low, above("head")); pawLow = Math.min(pawLow, above("hand_L")); }
        return done;
      };
      // Shift held for three seconds of the game's time (live: longer, to be seen), out to the clearing's far side
      const time = wait(live ? 5 : 3).then(() => { done = true; });
      await walkTo(world.spawn.x + 4, world.spawn.z + 1, { run: 1, arrived: running, limit: 20 });
      await time;
      expect(low < head - LOWER, `running, the head stays at ${low.toFixed(2)} m, standing ${head.toFixed(2)} m: not on all fours`);
      expect(pawLow < paw - 0.1, `running, the front paw stays at ${pawLow.toFixed(2)} m, standing ${paw.toFixed(2)} m: not on the ground`);
      await until(() => above("head") > head - 0.05, 2, `stopped running, the head stays at ${above("head").toFixed(2)} m, standing ${head.toFixed(2)} m`);
    }, "Around the clearing"],
    ["Run till tired", async () => {
      if (player.afloat) await walkTo(world.spawn.x, world.spawn.z, { arrived: () => !player.afloat, limit: 40 });
      // A standing tree in the first clearing with no other beaver at it (Bots gnaw there too), a run out from it and
      // back on dry land, and a way to that in a straight line, past what stands and the boxes the beaver would shove.
      const others = () => [...((window as { net?: { remotes: Map<number, { node: TransformNode }> } }).net?.remotes.values() ?? [])]
        .filter((r) => r.node.isEnabled()).map((r) => r.node.position);
      const along = (a: number) => new Vector3(Math.sin(a), 0, Math.cos(a));
      const ground = (p: Vector3) => new Vector3(p.x, world.heightAt(p.x, p.z) + 0.5, p.z);
      /** Nothing solid (a trunk, a rock, the ground of a hill) on the straight line from a to b, half a metre up, nor
       *  within the beaver's width and LEEWAY of it lower down (a low rock, a stump or a trunk beside the line). */
      const sweep = ball(stage.scene, RADIUS + LEEWAY), low = new Vector3(0, -0.2, 0); // a beaver-wide ball and more; 0.2 m below the line
      const clear = (a: Vector3, b: Vector3) => {
        const from = ground(a), d = ground(b).subtract(from), length = d.length();
        if (length < 0.2) return true;
        const dir = d.scale(1 / length);
        return !stage.physics.ray(from, dir, length, GROUND | SOLID | HEAVY) && !stage.physics.cast(sweep, Quaternion.Identity(), from.add(low), dir, length, SOLID);
      };
      // The loose boxes a beaver shoves along as it goes (the building site's crates; logs). A crate stands 0.5 m high,
      // under that line: a way straight through the site once shoved one along to the shop, before the Calendar
      // board's far end, where it stood in the beaver's way for the station "Read the calendar".
      const shoved = [...stage.bound.values()].filter((b) => b.shape?.type === PhysicsShapeType.BOX && isEnabled(b) && !world.sticks.some((s) => s.body === b));
      /** No such box within a beaver's width (and a little) of the straight way from a to b. */
      const free = (a: Vector3, b: Vector3) => shoved.every((body) => {
        const p = body.transformNode.position, half = body.shape!.getBoundingBox().extendSize;
        const dx = b.x - a.x, dz = b.z - a.z, t = Scalar.Clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t) > RADIUS + Math.hypot(half.x, half.z) + 0.2; // m
      });
      /** A way the beaver can walk straight from a to b: nothing solid in it, no box to shove. */
      const way = (a: Vector3, b: Vector3) => clear(a, b) && free(a, b);
      const plan = (t: number) => {
        const tree = world.trees![t]!, side = (a: number) => tree.place.add(along(a).scale(tree.radius + 0.35));
        if (others().some((o) => Math.hypot(o.x - tree.place.x, o.z - tree.place.z) < 3)) return undefined;
        const towards = Math.atan2(player.feet.x - tree.place.x, player.feet.z - tree.place.z);
        // The lanes round the trunk, nearest the way it came first; to the lane's near end straight, or else by a lane's
        // far end (its own first), round what stands or lies between: the trunk itself, when its mushrooms grow on the
        // side it came from.
        const all = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((k) => {
          const heading = towards + k * Math.PI / 6, stand = side(heading), far = stand.add(along(heading).scale(LEG));
          const dry = [0, 0.25, 0.5, 0.75, 1].every((f) => {
            const p = stand.add(along(heading).scale(LEG * f));
            return world.heightAt(p.x, p.z) > world.waterLevel + 0.2;
          });
          return { k, heading, stand, far, dry, ok: dry && clearOfMushrooms(stand) && way(stand, far) };
        });
        const lanes = all.filter((l) => l.ok);
        const direct = lanes.find((l) => Math.abs(l.k) <= 2 && way(player.feet, l.stand));
        if (direct) return { i: t, side, heading: direct.heading, stand: direct.stand, far: direct.far, via: undefined };
        for (const l of lanes) {
          const by = [l, ...all.filter((o) => o !== l && o.dry)].find((o) => way(player.feet, o.far) && (o === l || way(o.far, l.stand)));
          if (by) return { i: t, side, heading: l.heading, stand: l.stand, far: l.far, via: by.far };
        }
        return undefined;
      };
      // Farthest from the building site first: the tour's own tree work ("Fell a tree", wood for the dam) takes the
      // nearest first, and another page in the tour's world felled that one while this beaver ran, so that back at it
      // E would gnaw nothing, or stood at it, so that this one went round the trunk while its stamina came back.
      const trees = standingTrees(needBuild()).reverse();
      let chosen: ReturnType<typeof plan>;
      try {
        if (!trees.length) skip("no tree left standing");
        chosen = trees.map(plan).find((p) => !!p);
      } finally { sweep.dispose(); }
      const { i, side, heading, stand, far, via } = chosen ?? skip(`no standing tree with a clear, dry way to it past the crates and a run beside it, away from its mushrooms (${trees.join(", ")})`);
      // Round the trunk from there until E would gnaw it (not a neighbour on the way), on the sides clear of mushrooms; the
      // side that worked first next time.
      let best = 0;
      const toTree = async () => {
        const gnaws = () => player.offer()?.action === "gnaw" && build()?.gnaws === i;
        for (const k of [best, 0, 1, -1, 2, -2, 3]) {
          const at = side(heading + k * Math.PI / 3);
          if (!clearOfMushrooms(at)) continue;
          await walkTo(at.x, at.z, { near: NEAR, arrived: gnaws, limit: 10 }).catch(() => {});
          if (gnaws()) { best = k; return; }
        }
        const fell = standing(build()?.state.trees[i])?.fell !== undefined ? `; tree ${i} fell meanwhile` : "";
        expect(false, `went round tree ${i}, E would never gnaw it (E would: ${player.offer()?.action ?? "nothing"}${fell})`);
      };
      // By the lane's far end, when that is the way round: a point on the way, near enough, as toTree's tries are.
      if (via) await walkTo(via.x, via.z, { near: 1, limit: 20 }).catch(() => {});
      await toTree();
      // Shift held, out and back, until it is tired.
      for (let leg = 0; !player.tired; leg++) {
        expect(leg < 20, `ran ${leg} times ${LEG} m with Shift held, never tired (stamina ${player.stamina.toFixed(2)})`);
        const at = leg % 2 ? stand : far;
        await walkTo(at.x, at.z, { run: 1, near: 0.5, arrived: () => player.tired, limit: 15 });
        if (!player.tired) expect(barShown(), `stamina at ${player.stamina.toFixed(2)}, its bar is not shown`);
      }
      // Shift still held, on along the way it went: after a moment to brake, no faster than a walk.
      const since = player.motion.time, from = player.feet.clone(), on = Vector3.Distance(player.feet, stand) > LEG / 2 ? stand : far;
      let fastest = 0;
      await walkTo(on.x, on.z, { run: 1, near: 0.3, limit: 10, arrived: () => {
        const t = player.motion.time - since;
        if (t > BRAKE) fastest = Math.max(fastest, player.motion.speed);
        return t > BRAKE + 1;
      } });
      expect(Vector3.Distance(from, player.feet) > 0.5, "tired, it did not walk on at all");
      expect(fastest > 0 && fastest < WALK_SPEED * 1.1, `tired with Shift held, it went ${fastest.toFixed(2)} m/s, not a walk (${WALK_SPEED} m/s)`);
      // To the tree, and a gnaw at it: the stamina comes back faster than standing would bring it.
      await toTree();
      expect(player.stamina < 0.75, `back at the tree, its stamina is already ${player.stamina.toFixed(2)}`);
      expect(barShown(), `stamina at ${player.stamina.toFixed(2)}, its bar is not shown`);
      // Counted step by step, the steps it gnawed only: on a busy machine one picture holds several steps, and those after
      // the tree fell under the last bites (or before the first) rest it at the slower rate.
      let took = 0, rose = 0, last: { time: number; stamina: number } | undefined;
      const watch = everyStep(() => {
        const { time } = player.motion, { stamina } = player;
        if (last && player.motion.action === "gnaw") { took += time - last.time; rose += stamina - last.stamina; } // the step since last
        last = { time, stamina };
      });
      // Whether this beaver's last bites fell the tree (its bites add up round after round, others' too).
      let felled = false;
      const off = game.events.on("buildChange", ({ change, remote }) => { if (!remote && change.type === "fell" && change.tree === i) felled = true; });
      want.act = true;
      try {
        await until(() => player.motion.action === "gnaw", 3, "E at the tree, no gnaw");
        await until(() => player.motion.action !== "gnaw" || took >= GNAW, GNAW + 1, "");
        const resting = took / REST_TIME;
        expect(took >= 0.3, `it gnawed only ${took.toFixed(2)} s`); // the tree may fall under the last bites
        expect(rose > resting * (1 + GNAW_RATE) / 2, `gnawing ${took.toFixed(2)} s brought back ${rose.toFixed(3)} of its stamina, resting would ${resting.toFixed(3)}`);
        if (live) await wait(1.5); // a moment more to be seen
      } finally { want.act = false; watch(); off(); }
      // Its stamina full again: the bar goes.
      await rest();
      await until(() => !barShown(), 4, "stamina full again, its bar is still shown");
      // Felled here, the tree is gnawed into wood, as a player would use it: left lying, it lies wherever it fell (a
      // lane's way, not the clearing's) for good, across the foot of a neighbour the dam work fells later.
      if (felled) await split(i);
    }, "Around the clearing"],
  ];
};
