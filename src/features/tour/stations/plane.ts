// The Plane: parked on the meadow east of the pond. With empty paws beside it E offers "Fly"; the beaver climbs in and
// the plane flies by itself, up over the treetops, once round the clearing inside the bank and back down to the spot
// it left, where the beaver climbs out beside it. Nothing is offered in the air.
import { BESIDE } from "../../plane/place.ts";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";

/** What the plane feature puts on window for tools (src/features/plane/index.ts); only the part the tour needs. */
interface PlaneDebug { park: { x: number; z: number; heading: number }; cruise: number; loop: number; duration: number; flying: boolean }

/** m beyond the loop the feet may go: the curves onto and off it, and the wing's half span. Well inside the bank (33). */
const MARGIN = 3.5;
/** m: the feet's height over the ground at cruise counts from this much under the plane's cruise height. */
const NEAR_CRUISE = 1;
/** m: how far under the ground or the water the feet may seem to go: the ground's colliders are finer than heightAt. */
const UNDER = 0.05;
/** On the way from the spawn to the plane: south-east of the pond, past the trampoline. */
const WAY = { x: 12, z: -0.5 };

export const plane = (kit: Kit): Station[] => {
  const { player, world, frame, until, tap, expect, after, walkTo, everyStep, stage } = kit;
  return [
    ["Fly the plane", async () => {
      const debug = (window as { plane?: PlaneDebug }).plane ?? skip("no plane feature");
      if (player.afloat) await walkTo(world.spawn.x, world.spawn.z, { arrived: () => !player.afloat, limit: 40 });
      expect(!player.carrying, "wanted to start with empty paws, a stick in them");
      // 1. Beside the cockpit, one side or the other.
      const park = { ...debug.park }, f = { x: Math.sin(park.heading), z: Math.cos(park.heading) };
      const beside = (side: number) => ({ x: park.x + f.z * BESIDE * side, z: park.z - f.x * BESIDE * side });
      // Round the pond's south shore and past the trampoline (E offers other things on the way: walking on by them).
      const flies = () => player.offer()?.text === "Fly";
      const go = (x: number, z: number, near: number) => walkTo(x, z, { run: 1, near, arrived: flies, limit: 40, hop: true });
      if (Math.hypot(player.feet.x - park.x, player.feet.z - park.z) > 6) await go(WAY.x, WAY.z, 1.5);
      for (let attempt = 0; attempt < 3 && !flies(); attempt++) await go(beside(attempt % 2 ? -1 : 1).x, beside(attempt % 2 ? -1 : 1).z, 0.2).catch(() => undefined);
      expect(flies(), `beside the plane E would "${player.offer()?.text}", not "Fly"`);
      // 2. In, and off.
      const start = after("flightStart");
      await tap("act");
      await until(start, 2, "pressed E at the plane, it never took off");
      expect(player.riding && debug.flying, "the plane took off, but the player does not ride");
      expect(player.offer() === undefined, `in the plane E would "${player.offer()?.text}", not nothing`);
      // 3. Every step until it lands: up over the treetops, inside the loop, never under the ground or in the water.
      const end = after("flightEnd"), ground = world.heightAt(park.x, park.z);
      let top = -Infinity, far = 0, low = Infinity, lowAt = "", offered = "", t = 0;
      const level = player.waterLevel ?? -Infinity;
      const stop = everyStep(() => {
        if (!debug.flying) return;
        const { x, y, z } = player.feet;
        top = Math.max(top, y - ground);
        far = Math.max(far, Math.hypot(x, z));
        const over = y - Math.max(world.heightAt(x, z), level);
        if (over < low) { low = over; lowAt = `${x.toFixed(1)}, ${z.toFixed(1)}`; }
        if (player.offer()) offered = player.offer()!.text;
      });
      try {
        while (!end()) {
          t += await frame();
          expect(t < debug.duration * 2, `flew for ${t.toFixed(0)} s and never landed`);
          if (!stage.paused) expect(player.riding || end(), "out of the plane in the air");
        }
      } finally { stop(); }
      expect(!offered, `in the air E offered "${offered}"`);
      expect(top > debug.cruise - NEAR_CRUISE, `the feet rose ${top.toFixed(1)} m over the parked spot's ground at most, not to the cruise height (${debug.cruise} m)`);
      expect(far < debug.loop + MARGIN, `the feet went ${far.toFixed(1)} m from the clearing's middle, beyond the loop (${debug.loop} m) and its margin`);
      expect(low > -UNDER, `the feet went ${(-low).toFixed(2)} m under the ground or the water at ${lowAt}`);
      expect(Math.abs(t - debug.duration) < 3, `the flight took ${t.toFixed(1)} s, not about ${debug.duration}`);
      // 4. Out beside it, on dry ground; the plane where it was.
      expect(!player.riding && !debug.flying, "landed, but the player still rides");
      await until(() => player.motion.grounded && !player.afloat, 1.5, `out of the plane, but not standing on dry ground (afloat: ${player.afloat})`);
      const d = Math.hypot(player.feet.x - park.x, player.feet.z - park.z);
      expect(d < 2, `climbed out ${d.toFixed(1)} m from the plane, not beside it`);
      const now = debug.park;
      expect(now.x === park.x && now.z === park.z && now.heading === park.heading, "the plane is parked somewhere else after the flight");
    }],
  ];
};
