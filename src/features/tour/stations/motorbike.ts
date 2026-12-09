// Motorbiking: the Motorbike every beaver always has. With a stick in its paws the ride input (B) does nothing; with
// empty paws it gets the beaver on, and E offers nothing then. Ridden along the path it goes faster than the
// Hoverboard, its feet on the pegs a set height over the ground, and straight at the pond it stops at the shore on dry
// ground. B again gets it off where it is, standing on the ground, and no Motorbike is left in the clearing.
//
// The ride goes where its way is free (land-ride.ts, as the Hoverboard's): it starts from the spawn, beside the path.
import { BOARD_SPEED } from "../../../player/state.ts";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";
import { ALONG, OFF } from "./hoverboard.ts";
import { landRide } from "./land-ride.ts";

/** What the motorbike feature puts on window for tools (src/features/motorbike/index.ts); only the part the tour needs. */
interface BikeDebug { riding: boolean; speed: number; seat: number }

export const motorbiking = (kit: Kit): Station[] => {
  const { player, world, stage, walkTo, until, wait, key, tap, expect, after, fetchStick } = kit;
  const { ride, atShore } = landRide(kit, "motorbike");
  const level = () => player.waterLevel ?? -Infinity;
  /** The Motorbikes drawn in the clearing now: their meshes that are shown. */
  const shown = () => stage.scene.meshes.filter((m) => m.name.startsWith("motorbike") && m.isEnabled()).length;
  return [
    ["Ride the motorbike", async () => {
      const bike = (window as { motorbike?: BikeDebug }).motorbike ?? skip("no motorbike feature");
      // 1. A stick in its paws: B does nothing.
      await fetchStick();
      const early = after("motorbikeOn");
      key("KeyB");
      await wait(0.5);
      expect(!early() && !player.riding && !bike.riding, "pressed B with a stick in its paws, and the beaver got on its motorbike");
      expect(!!player.carrying, "pressed B with a stick in its paws, and the stick is gone");
      if (player.offer()?.action === "drop") await tap("act"); else player.putDown();
      await until(() => !player.carrying && player.motion.action === "none", 3, "pressed E to put the stick down, it is still in the paws");
      // 2. Empty paws, on dry land by the path: B gets it on.
      await walkTo(world.spawn.x, world.spawn.z, { near: 0.5, limit: 40, hop: true });
      await until(() => player.motion.grounded && !player.afloat, 2, "at the spawn, but not standing on dry ground");
      const on = after("motorbikeOn");
      key("KeyB");
      await until(on, 2, "pressed B with empty paws on dry land, the beaver never got on its motorbike");
      expect(player.riding && bike.riding, "got on the motorbike, but the player does not ride");
      await until(() => shown() > 0, 1, "on the motorbike, but none is drawn under the beaver");
      // 3. E offers nothing while it rides.
      expect(player.offer() === undefined, `on the motorbike E would "${player.offer()?.text}", not nothing`);
      // 4. Along the path faster than the Hoverboard, the feet at the seat's height; 5. straight at the pond, until it
      // stops at the shore.
      const knocked = after("motorbikeOff");
      const m = await ride(() => player.riding && bike.riding && !knocked());
      expect(m.along > ALONG, `rode ${m.along.toFixed(1)} m along the path, not over ${ALONG}`);
      expect(m.top > BOARD_SPEED, `rode at ${m.top.toFixed(2)} m/s at most, no faster than the hoverboard (${BOARD_SPEED} m/s)`);
      expect(m.hover[0] > bike.seat - OFF && m.hover[1] < bike.seat + OFF, `the feet were ${m.hover[0].toFixed(2)} … ${m.hover[1].toFixed(2)} m over the ground (lowest at ${m.low}), not about ${bike.seat}`);
      atShore(m);
      // 6. B again: off where it is, on dry ground, and the motorbike is gone.
      const off = after("motorbikeOff");
      key("KeyB");
      await until(off, 2, "pressed B on the motorbike, the beaver never got off");
      expect(!player.riding && !bike.riding, "got off the motorbike, but the player still rides");
      await until(() => player.motion.grounded && !player.afloat, 1.5, `off the motorbike, but not standing on the ground (afloat: ${player.afloat})`);
      expect(world.heightAt(player.feet.x, player.feet.z) > level(), "got off the motorbike over the water");
      await until(() => shown() === 0, 1, () => `off the motorbike, but ${shown()} of its meshes are still in the clearing`);
    }, "Motorbiking"],
  ];
};
