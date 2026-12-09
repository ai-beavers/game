// Hoverboarding: the Hoverboard beside the path near the spawn. With empty paws beside it E offers "Step on"; on it,
// the move keys glide it along the path faster than the beaver runs, its feet a hand's width over the ground, and
// straight at the pond it stops at the shore on dry ground. E steps it off beside the board, which stays there.
//
// The ride goes where its way is free (land-ride.ts), and the board, left at the shore, starts the next round on a
// free way to the path.
import { RUN_SPEED } from "../../../contracts.ts";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";
import { landRide } from "./land-ride.ts";

/** What the hoverboard feature puts on window for tools (src/features/hoverboard/index.ts); only the part the tour needs. */
interface BoardDebug { place: { x: number; z: number; heading: number }; home: { x: number; z: number }; hover: number; riding: boolean }

/** m the feet may be off the hover height over the ground: the ground's colliders are finer than heightAt. */
export const OFF = 0.07;
/** m of the path to glide along, at least: from end to end and back, or end to end from one beside it (pathLegs). */
export const ALONG = 12;

export const hoverboarding = (kit: Kit): Station[] => {
  const { player, world, walkTo, until, tap, expect, after, reach } = kit;
  const { ride, atShore } = landRide(kit, "hoverboard");
  return [
    ["Ride the hoverboard", async () => {
      const board = (window as { hoverboard?: BoardDebug }).hoverboard ?? skip("no hoverboard feature");
      if (player.afloat) await walkTo(world.spawn.x, world.spawn.z, { arrived: () => !player.afloat, limit: 40 });
      expect(!player.carrying, "wanted to start with empty paws, a stick in them");
      // 1. Up to the board, beside its middle, where it lies now.
      const place = board.place, f = { x: Math.sin(place.heading), z: Math.cos(place.heading) };
      const beside = (side: number) => ({ x: place.x + f.z * 0.6 * side, z: place.z - f.x * 0.6 * side });
      await reach("use", (attempt) => beside(attempt % 2 ? -1 : 1), true); // one side, else the other
      expect(player.offer()?.text === "Step on", `beside the hoverboard E would "${player.offer()?.text}", not "Step on"`);
      // 2. On it.
      const on = after("boardOn");
      await tap("act");
      await until(on, 2, "pressed E at the hoverboard, the beaver never stepped on");
      expect(player.riding && board.riding, "stepped onto the hoverboard, but the player does not ride");
      expect(player.offer()?.text === "Step off", `on the hoverboard E would "${player.offer()?.text}", not "Step off"`);
      // 3. Along the path, from end to end and back (up to the building site and down to its south end from where it
      // lies after a reload); 4. over the meadow to a spot with a free way to the shore, then straight at the pond,
      // until it stops at the shore.
      const knocked = after("boardOff");
      const m = await ride(() => player.riding && !knocked());
      expect(m.along > ALONG, `glided ${m.along.toFixed(1)} m along the path, not over ${ALONG}`);
      expect(m.top > RUN_SPEED, `glided at ${m.top.toFixed(2)} m/s at most, no faster than running (${RUN_SPEED} m/s)`);
      expect(m.hover[0] > board.hover - OFF && m.hover[1] < board.hover + OFF, `the feet were ${m.hover[0].toFixed(2)} … ${m.hover[1].toFixed(2)} m over the ground (lowest at ${m.low}), not about ${board.hover}`);
      atShore(m);
      // 5. Off it, beside the board, which stays there.
      const stoppedAt = player.feet.clone(), off = after("boardOff");
      await tap("act");
      await until(off, 2, "pressed E on the hoverboard, the beaver never stepped off");
      expect(!player.riding && !board.riding, "stepped off, but the player still rides");
      await until(() => player.motion.grounded && !player.afloat, 1.5, `off the hoverboard, but not standing on dry ground (afloat: ${player.afloat})`);
      const left = board.place;
      expect(Math.hypot(left.x - stoppedAt.x, left.z - stoppedAt.z) < 0.3, `the hoverboard lies at ${left.x.toFixed(1)}, ${left.z.toFixed(1)}, not where it was left (${stoppedAt.x.toFixed(1)}, ${stoppedAt.z.toFixed(1)})`);
      expect(Math.hypot(left.x - board.home.x, left.z - board.home.z) > 3, "the hoverboard went back by the spawn");
    }, "Hoverboarding"],
  ];
};
