// A stalk: at dusk the beaver walks to about 12 m from a grazing deer, goes low in a crawl (Y held) and creeps up on
// it, on while every deer near has its head down, still while one stands and looks up. Close enough, it touches the
// deer's flank: the HUD says so, the deer bounds off into the forest and the herd follows. Live it plays only in the
// deer's hours and never sets the clock.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { DEER_ALERT, deerHours, type Deer } from "../../life/brain.ts";
import { dayAt } from "../../sky/clock.ts";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";

const ACTIVITY = "Stalk a deer";
const START = 12; // m from the deer where the crawl begins
const EYES = DEER_ALERT + 1.5; // m: a deer this near that stands with its head up could see the beaver move
const LIMIT = 150; // s of creeping and freezing at most

interface LifeDebug { animals: { deer: Deer[] }; touches: number }

export const stalk = (kit: Kit): Station[] => {
  const { player, world, live, want, wait, until, walkTo, flat, expect, sky, hudText, everyStep, frame } = kit;
  /** A place START m from the deer on dry, open ground, the way into the clearing, with dry ground all the way to it. */
  const startFor = (d: Deer) => {
    const inward = Math.atan2(-d.z, -d.x), dry = (x: number, z: number) => world.heightAt(x, z) > world.waterLevel + 0.1;
    for (const turn of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) {
      const a = inward + turn, x = d.x + Math.cos(a) * START, z = d.z + Math.sin(a) * START;
      let ok = true;
      for (let k = 0; k <= 24 && ok; k++) ok = dry(d.x + (x - d.x) * k / 24, d.z + (z - d.z) * k / 24);
      if (ok) return { x, z };
    }
    return skip("no dry way up to the grazing deer");
  };
  return [
    [ACTIVITY, async () => {
      const s = sky(), life = (window as { life?: LifeDebug }).life ?? skip("no deer");
      if (live && !deerHours(dayAt(s.hour).sunHeight)) return skip(`no deer about at ${s.hour.toFixed(1)} h`);
      if (live && s.rain > 0.35) return skip("the deer wait under the trees in the rain");
      const hour = s.hour, running = s.running;
      let stop = () => {};
      try {
        if (!live) {
          s.running = false;
          s.setHour(19.6);
          s.setWeather("fair");
          player.teleport(world.spawn.x, world.heightAt(world.spawn.x, world.spawn.z), world.spawn.z);
        }
        const herd = () => life.animals.deer;
        await until(() => herd().some((d) => d.state === "graze"), 60, "no deer came out to graze at dusk");
        const d = herd().find((o) => o.state === "graze")!, from = startFor(d);
        // Walking up, and far enough off that it grazes on.
        await walkTo(from.x, from.z, { near: 0.6, limit: 60, hop: true });
        await until(() => d.state === "graze" || d.state === "drink", 30, `the deer walked on and never stood to graze (${d.state})`);
        expect(d.state !== "flee", "walked up to 12 m, the deer already bounds off");
        await wait(live ? 2 : 1); // a look at it from here
        const touches = life.touches, before = new Map(herd().map((o) => [o, o.touched]));
        let fled = "";
        const toward = new Vector3();
        want.crawl = true;
        // Every physics step: on towards the deer while every deer near has its head down, still while one looks up.
        stop = everyStep(() => {
          const watched = herd().some((o) => o.state !== "away" && o.state !== "walk" && o.state !== "flee" && flat(o.x, o.z) < EYES && (o.head < 0.7 || o.alert > 0.2));
          want.to = watched || player.motion.low !== "crawl" ? undefined : toward.set(d.x, 0, d.z);
          if (!fled && d.state === "flee" && life.touches === touches) fled = `${flat(d.x, d.z).toFixed(1)} m off`;
        });
        await until(() => life.touches > touches || !!fled || d.state === "away", LIMIT,
          () => `crept and froze ${LIMIT} s, never reached the deer (${flat(d.x, d.z).toFixed(1)} m off, ${d.state})`);
        stop();
        want.to = undefined;
        expect(!fled, `the deer saw the beaver creep and bounded off before the touch (${fled})`);
        expect(life.touches === touches + 1, `crept up on the deer, ${life.touches - touches} touches counted`);
        // The deer touched: the one crept up on, or one of the herd that stood on the way to it.
        const t = herd().find((o) => o.touched > (before.get(o) ?? 0));
        expect(!!t, "a touch was counted, but no deer was touched");
        expect(t!.state === "flee", `touched the deer, it does not bound off (${t!.state})`);
        expect(hudText("announcement") === "You touched a deer!", `touched a deer, the HUD says "${hudText("announcement")}"`);
        const near = flat(t!.x, t!.z);
        await wait(live ? 3 : 1.5); // held low, it watches the deer go
        want.crawl = false;
        expect(flat(t!.x, t!.z) > near + 3, "the touched deer bounded off, but not away from the beaver");
        await until(() => herd().every((o) => o.state === "away" || o.state === "flee"), 6, "the touched deer bounded off, the herd stayed");
        await frame();
      } finally {
        stop();
        want.to = undefined;
        want.crawl = false;
        if (!live) { s.setHour(hour); s.running = running; s.setWeather("auto"); }
      }
    }, ACTIVITY],
  ];
};
