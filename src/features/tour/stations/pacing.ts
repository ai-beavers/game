// Steady pictures: W held as a person holds it walks the beaver at walking speed, the game's time keeps up with the
// real one, and pictures keep coming at their rate meanwhile. With ?fps=24 (the stream's views, src/engine.ts run)
// that is 24 a second, not every other one of them; uncapped as many as the display gives, here at least a few.
import { WALK_SPEED } from "../../../contracts.ts";
import { pictureCap } from "../../../engine.ts";
import type { Kit } from "../kit.ts";
import type { Station } from "../live.ts";

const HOLD = 1.5; // s of real time W is held
const CAPPED = pictureCap() === 24;

export const pacing = (kit: Kit): Station[] => {
  const { player, world, stage, walkTo, wait, until, expect, press, frame } = kit;
  return [
    ["Steady pictures", async () => {
      // The camera behind the beaver, facing the open clearing: W walks there.
      await walkTo(world.spawn.x + 1, world.spawn.z + 3);
      await wait(0.6);
      let pictures = 0, game = 0;
      const counted = stage.scene.onAfterRenderObservable.add(() => { pictures++; });
      const from = player.feet.clone(), started = performance.now();
      press("KeyW", "keydown");
      try {
        while (performance.now() - started < HOLD * 1000) game += await frame();
      } finally { press("KeyW", "keyup"); stage.scene.onAfterRenderObservable.remove(counted); }
      const real = (performance.now() - started) / 1000, walked = Math.hypot(player.feet.x - from.x, player.feet.z - from.z);
      const rate = pictures / real, pace = game / real / stage.timeScale;
      expect(pace > 0.75 && pace < 1.25, `${real.toFixed(2)} s of real time held ${game.toFixed(2)} s of the game at ${stage.timeScale}×: the game ran at ${pace.toFixed(2)} of its speed`);
      // From standing it takes a moment to get going: at least half of walking speed over the whole hold.
      expect(walked > WALK_SPEED * game * 0.5, `W held for ${game.toFixed(2)} s of the game, the beaver walked only ${walked.toFixed(2)} m`);
      if (CAPPED) expect(rate >= 18 && rate <= 25, `${rate.toFixed(1)} pictures a second at fps=24, not 24`);
      else expect(rate >= 12, `only ${rate.toFixed(1)} pictures a second`);
      // Let go: the beaver stops.
      await until(() => Math.hypot(player.velocity.x, player.velocity.z) < 0.05, 1.5, "W let go, the beaver walks on");
      console.log(`[tour] Steady pictures: ${rate.toFixed(1)} pictures a second${CAPPED ? " at fps=24" : ""}, ${walked.toFixed(2)} m in ${game.toFixed(2)} s of the game`);
    }, "Around the clearing"],
  ];
};
