// Waking the Cyclops: in the canoe out over the pond's deep basin, it rises beside the canoe, watches it with its one
// eye, blinks and sinks again; the beaver stays riding at the water's level the whole time. Over the basin again the
// same day it stays down; then back to the bank and out.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";

type P = { x: number; z: number };
/** What the canoe and cyclops features put on window for tools (src/features/canoe, src/features/cyclops); only the
 *  part the tour needs. */
interface CanoeDebug { place: P & { heading: number }; bank: P }
interface CyclopsDebug {
  state: "asleep" | "rising" | "watching" | "sinking";
  risenToday: boolean; basin: P; looking: boolean; shown: boolean; at: P;
  dawn(): void;
}

export const cyclops = (kit: Kit): Station[] => {
  const { player, world, want, frame, until, tap, expect, after, last, pond, walkTo, reach, everyStep, wait } = kit;
  return [
    ["Wake the cyclops", async () => {
      if (!pond) return skip("no pond");
      const canoe = (window as { canoe?: CanoeDebug }).canoe ?? skip("no canoe feature");
      const cyclops = (window as { cyclops?: CyclopsDebug }).cyclops ?? skip("no cyclops feature");
      if (player.afloat) await walkTo(world.spawn.x, world.spawn.z, { arrived: () => !player.afloat, limit: 40 });
      expect(!player.carrying, "wanted to start with empty paws, a stick in them");
      await until(() => cyclops.state === "asleep", 12, `before the canoe went out the cyclops is ${cyclops.state}`); // a round before may have left it up
      cyclops.dawn(); // a new day for it: it may rise this round
      expect(!cyclops.shown, "before the canoe went out the cyclops is drawn");
      // Listening from before the beaver gets in: where the pond is low, the canoe slides out from its bank right over
      // the basin's edge.
      const rose = after("cyclopsRise");
      // 1. Into the canoe, beside its stern, as the "Paddle a canoe" station does.
      const place = canoe.place, f = { x: Math.sin(place.heading), z: Math.cos(place.heading) };
      const beside = (side: number) => ({ x: place.x - f.x * 0.6 + f.z * 0.65 * side, z: place.z - f.z * 0.6 - f.x * 0.65 * side });
      await reach("use", (attempt) => beside(attempt % 2 ? -1 : 1), true, "Get in");
      const sat = after("canoeIn");
      await tap("act");
      await until(sat, 2, "pressed E at the canoe, the beaver never got in");

      // Riding at the water's level, never swimming, the whole way; the camera turned onto the cyclops while it is up,
      // as a player would look at it.
      let off = 0, fell = false, zoomed = false;
      const wet = after("enterWater");
      const stop = everyStep(() => {
        if (!player.riding) fell = true;
        off = Math.max(off, Math.abs(player.feet.y - (player.waterLevel ?? 0)));
        if (cyclops.state !== "asleep") {
          const at = cyclops.at, face = Math.atan2(at.x - player.feet.x, at.z - player.feet.z), yaw = face + Math.PI;
          player.camera.turn(Math.atan2(Math.sin(yaw - player.camera.yaw), Math.cos(yaw - player.camera.yaw)) * 0.05, 0);
          if (!zoomed) { zoomed = true; player.camera.zoom(2.2); } // back, to take in all of it
        } else if (zoomed) { zoomed = false; player.camera.zoom(1 / 2.2); }
      });
      let t = 0;
      /** Paddles to p until within near m, or done() says so. */
      const paddle = async (p: P, near: number, done = () => false) => {
        want.to = new Vector3(p.x, 0, p.z);
        try {
          // Held up (another beaver, a trunk in the water): a stroke to one side, then on again.
          let stuck = 0, aside = 0, tries = 0;
          while (Math.hypot(p.x - player.feet.x, p.z - player.feet.z) > near && !done()) {
            const dt = await frame();
            t += dt;
            stuck = aside > 0 || Math.hypot(player.velocity.x, player.velocity.z) > 0.08 ? 0 : stuck + dt;
            if (stuck > 1.5) { aside = 1.2; want.side = ++tries % 2 ? 1 : -1; stuck = 0; }
            if (aside > 0 && (aside -= dt) <= 0) want.side = 0;
            expect(t < 120, `paddled for 120 s: at ${player.feet.x.toFixed(1)}, ${player.feet.z.toFixed(1)} on the way to ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
            expect(!fell && !wet(), "fell out of the canoe on the way");
          }
        } finally { want.to = undefined; want.side = 0; }
      };
      const basin = cyclops.basin;
      // West of the pond's middle, clear of the lodge and of the race's start line (it lies east of the basin's
      // middle and counts only eastwards): from there, and from the bank south of it, the way to the basin never
      // crosses it eastwards.
      const west = { x: pond.x - 1.9, z: pond.z };
      try {
        // 2. Out over the basin (or already there): it rises beside the canoe.
        if (player.feet.z > pond.z) await paddle(west, 0.8, rose);
        await paddle(basin, 0.8, rose);
        await until(rose, 4, `over the basin at ${player.feet.x.toFixed(1)}, ${player.feet.z.toFixed(1)}, the cyclops never rose (${cyclops.state})`);
        expect(cyclops.shown && cyclops.risenToday, `it rose, but it is ${cyclops.shown ? "shown" : "hidden"}, risen today: ${cyclops.risenToday}`);
        const from = cyclops.at, near = Math.hypot(from.x - player.feet.x, from.z - player.feet.z);
        expect(near > 1 && near < 4, `it rose ${near.toFixed(1)} m from the canoe, not beside it`);
        // 3. Up, it watches the canoe with its eye; blinks; sinks; gone.
        const blinked = after("cyclopsBlink"), sank = after("cyclopsSink");
        await until(() => cyclops.state === "watching", 6, `rising for 6 s, it is ${cyclops.state}`);
        await until(() => cyclops.looking, 1.5, "it watches, but its eye is not on the canoe");
        await until(blinked, 6, "it watched for 6 s, it never blinked");
        expect(cyclops.state === "watching" && cyclops.looking, `it blinked, but it is ${cyclops.state}, ${cyclops.looking ? "looking" : "not looking"} at the canoe`);
        await until(sank, 5, `it blinked, it never sank (${cyclops.state})`);
        await until(() => cyclops.state === "asleep", 6, `sinking for 6 s, it is ${cyclops.state}`);
        expect(!cyclops.shown, "asleep again, but still drawn");
        expect(!!last.cyclopsRise?.place && !!last.cyclopsSink?.place, "rise and sink without a place");
        // 4. Away from the basin and over it again: once a day, it stays down.
        const again = after("cyclopsRise");
        await paddle(west, 0.8);
        await paddle(basin, 0.8);
        await wait(3);
        expect(!again() && cyclops.state === "asleep", `over the basin again the same day, it ${again() ? "rose again" : `is ${cyclops.state}`}`);
        // 5. Back to the canoe's bank, south of the basin, until it stops at the shore.
        want.to = new Vector3(canoe.bank.x, 0, canoe.bank.z);
        try {
          for (let still = 0, since = 0; still < 0.6 || since < 2;) {
            const dt = await frame();
            t += dt; since += dt;
            expect(t < 120, `paddled for 120 s, still at ${player.feet.x.toFixed(1)}, ${player.feet.z.toFixed(1)}`);
            expect(!fell && !wet(), "fell out of the canoe on the way");
            still = Math.hypot(player.velocity.x, player.velocity.z) < 0.03 ? still + dt : 0;
          }
        } finally { want.to = undefined; }
      } finally { stop(); }
      expect(off < 0.15, `left the water's level by ${off.toFixed(2)} m with the cyclops about`);
      // 6. Out onto the bank.
      const out = after("canoeOut");
      await tap("act");
      await until(out, 2, "pressed E in the canoe, the beaver never got out");
      expect(last.canoeOut!.outcome === "bank", `by the bank it got out into the ${last.canoeOut!.outcome}`);
      await until(() => player.motion.grounded && !player.afloat, 1.5, "out on the bank, but not standing on dry ground");
    }, "Canoeing"],
  ];
};
