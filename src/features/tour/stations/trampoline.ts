// The Trampoline (a viewer's wish: "jump on trampoline"): in the meadow east of the spawn. Walking into it the beaver
// stays on the grass, its mat too high to step onto; a jump takes it up onto the mat, and the mat springs it back up.
// Space held, each bounce goes higher, well over any jump; let go, the bounces die down until it stands on the mat.
// Then it walks off the edge down to the grass.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { STEP } from "../../../engine.ts";
import { DOUBLE_JUMP_HEIGHT, JUMP_HEIGHT } from "../../../player/index.ts";
import { MAX_RISE } from "../../trampoline/rules.ts";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";

/** What the trampoline feature puts on window for tools (src/features/trampoline/index.ts). */
interface TrampolineDebug { place: { x: number; z: number; radius: number; top: number }; bounces: number; top: number; on: boolean }

/** m from the frame's edge the beaver starts its run-up, west of it. */
const RUN_UP = 1.6;
/** Bounces with Space held, then with it let go, at most. */
const PUMPS = 6, SETTLE = 14;

export const trampoline = (kit: Kit): Station[] => {
  const { player, world, want, wait, until, walkTo, expect, since, after, live } = kit;
  return [
    ["Jump on the trampoline", async () => {
      const t = (window as { trampoline?: TrampolineDebug }).trampoline ?? skip("no trampoline feature");
      const { x, z, radius, top } = t.place, ground = world.heightAt(x, z);
      const centre = new Vector3(x, 0, z), above = () => player.feet.y - ground - top; // m the feet are over the mat
      // 1. To its west side, facing it.
      const sx = x - radius - RUN_UP;
      await walkTo(sx, z, { near: 0.3, hop: true, limit: 60 });
      player.camera.yaw = -Math.PI / 2 + Math.PI; // from behind the beaver, looking east at it
      if (live) await wait(1.5);
      // 2. Walking into it does not get it up: the mat is higher than a step.
      want.to = centre;
      try { await wait(2.5); } finally { want.to = undefined; }
      expect(!t.on && player.feet.y < ground + top / 2, `walked into the trampoline and got up onto it (feet ${(player.feet.y - ground).toFixed(2)} m up), not a jump`);
      // 3. Back for a run-up, then at it again with a jump at its edge, on to the middle.
      const bounced = since("bounce");
      await walkTo(sx, z, { near: 0.3, limit: 10 });
      let jumpedAt = 0, peak = -Infinity;
      want.to = centre;
      try {
        await until(() => Math.hypot(player.feet.x - x, player.feet.z - z) < radius + 0.3, 5, "never came up to the trampoline's edge");
        jumpedAt = Math.hypot(player.feet.x - x, player.feet.z - z);
        const watch = kit.everyStep(() => { peak = Math.max(peak, above()); });
        want.jump = true;
        try {
          await wait(0.3);
          want.jump = false;
          await until(() => bounced() > 0, 4, () => `jumped at the trampoline ${jumpedAt.toFixed(2)} m from its middle, no bounce on its mat (the feet ${peak.toFixed(2)} m over it at most, now ${above().toFixed(2)} m, ${Math.hypot(player.feet.x - x, player.feet.z - z).toFixed(2)} m from its middle)`);
        } finally { watch(); }
      } finally { want.to = undefined; want.jump = false; }
      expect(Math.hypot(player.feet.x - x, player.feet.z - z) < radius + 0.2, "bounced, but not on the mat");
      // 4. Space held: every landing pushes into the mat, higher each time, over a jump and a Double jump together.
      let highest = 0, fell = false, calm = 0;
      const rises: number[] = [];
      const stop = kit.everyStep(() => {
        highest = Math.max(highest, above());
        const b = kit.last.bounce;
        if (b && rises.length < bounced()) rises.push(b.rise);
        if (player.motion.grounded && !t.on) fell = true;
        calm = t.on && player.motion.grounded ? calm + STEP : 0;
      });
      const pumped = PUMPS + 1, landed = after("land");
      try {
        want.jump = true;
        try { await until(() => bounced() >= pumped || fell, 15, () => `Space held on the trampoline, only ${bounced()} bounces in 15 s`); }
        finally { want.jump = false; }
        expect(!fell, `fell off the trampoline after ${bounced()} bounces, Space held`);
        // 5. Let go: lower each time, until it stands on the mat.
        await until(() => (bounced() > pumped && calm > 0.6) || fell, 12, () => `let go of Space, it still bounced 12 s on (${bounced() - pumped} bounces)`);
        expect(!fell, "let go of Space and fell off the trampoline");
      } finally { stop(); }
      const up = rises.slice(0, pumped), down = rises.slice(pumped);
      expect(up.slice(1).every((r, i) => r >= up[i]! - 1e-6), `Space held, the bounces did not go higher each time: ${up.map((r) => r.toFixed(2)).join(", ")} m`);
      expect(down.length > 1 && down.length < SETTLE, `let go, it bounced ${down.length} times before standing still, not a few`);
      expect(down.slice(1).every((r, i) => r < down[i]!), `let go, the bounces did not get lower each time: ${down.map((r) => r.toFixed(2)).join(", ")} m`);
      expect(highest > JUMP_HEIGHT + DOUBLE_JUMP_HEIGHT + 0.3, `the bounces took the feet only ${highest.toFixed(2)} m over the mat, hardly over a jump`);
      expect(highest < MAX_RISE + 0.15, `a bounce took the feet ${highest.toFixed(2)} m over the mat, over the most it gives, ${MAX_RISE} m`);
      expect(landed(), "no landing on the mat after the bounces");
      if (live) await wait(1);
      // 6. Off the edge, down to the grass.
      await walkTo(sx, z, { near: 0.4, limit: 10 });
      await until(() => player.motion.grounded, 2, "walked off the trampoline, never came down");
      expect(!t.on && player.feet.y < ground + 0.2, `walked off the trampoline, the feet still ${(player.feet.y - ground).toFixed(2)} m up`);
    }],
  ];
};
