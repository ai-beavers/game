// Hoverboarding: the Hoverboard beside the path near the spawn. With empty paws beside it E offers "Step on"; on it,
// the move keys glide it along the path faster than the beaver runs, its feet a hand's width over the ground, and
// straight at the pond it stops at the shore on dry ground. E steps it off beside the board, which stays there.
//
// Every glide goes where its straight way is free (way): the trading post, the workbench and the rest stand between
// the path and the pond, and the board stops at them as it should, short of the shore. So it goes straight at the pond
// from a spot on the meadow whose way to the shore is free, and the board, left at the shore, starts the next round
// on a free way to the path.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { RUN_SPEED } from "../../../contracts.ts";
import { SOLID } from "../../../physics.ts";
import { RADIUS } from "../../../player/index.ts";
import { PATH } from "../../../world/terrain.ts";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";

/** What the hoverboard feature puts on window for tools (src/features/hoverboard/index.ts); only the part the tour needs. */
interface BoardDebug { place: { x: number; z: number; heading: number }; home: { x: number; z: number }; hover: number; riding: boolean }

/** m the feet may be off the hover height over the ground: the ground's colliders are finer than heightAt. */
const OFF = 0.07;
/** m of the path to glide along, at least: from end to end and back, or end to end from one beside it (pathLegs). */
const ALONG = 12;
const [SOUTH, NORTH] = [PATH[0], PATH[3]].map(([x, z]) => new Vector3(x, 0, z)) as [Vector3, Vector3];
/** The ends of the path, the one further from x, z first. */
const ends = ({ x, z }: { x: number; z: number }) => Math.hypot(NORTH.x - x, NORTH.z - z) > Math.hypot(SOUTH.x - x, SOUTH.z - z) ? [NORTH, SOUTH] : [SOUTH, NORTH];
/** m from the middle line a free way keeps clear of colliders: the beaver's half width and a hand. */
const WIDE = RADIUS + 0.15;
/** m out from the shore the glide straight at the pond starts: room to turn and get up to speed. */
const RUN_UP = 4;
/** m between the points a way is tried at; m over the water its ground is dry; m short of the water the board stops. */
const STEP = 0.25, DRY = 0.02, BACK = 0.5;
/** m short of the spot the glide at the pond starts from, along the way there, that counts as there. */
const THERE = 0.4;

export const hoverboarding = (kit: Kit): Station[] => {
  const { player, world, stage, want, frame, until, tap, expect, after, pond, walkTo, reach } = kit;
  const level = () => player.waterLevel ?? -Infinity;
  /** The board's way from `from` straight towards `to`: its end, or undefined where a collider stands across it (at
   *  the middle line or either side, low or high over the ground: what stands fast, not what it pushes aside) or the
   *  ground under it is wet. Up to `to`; `shore`: up to the water, its end then BACK m short of it. */
  const way = (from: { x: number; z: number }, to: { x: number; z: number }, shore = false) => {
    const length = Math.hypot(to.x - from.x, to.z - from.z), d = { x: (to.x - from.x) / length, y: 0, z: (to.z - from.z) / length };
    for (let s = 0; s < length; s += STEP) {
      const x = from.x + d.x * s, z = from.z + d.z * s;
      if (world.heightAt(x, z) <= level() + DRY) return shore && s > BACK ? new Vector3(x - d.x * BACK, 0, z - d.z * BACK) : undefined;
      for (const o of [-WIDE, 0, WIDE]) for (const up of [0.15, 0.45]) {
        const at = { x: x + d.z * o, z: z - d.x * o };
        if (stage.physics.ray({ x: at.x, y: world.heightAt(at.x, at.z) + up, z: at.z }, d, STEP, SOLID)) return undefined;
      }
    }
    return shore ? undefined : new Vector3(to.x, 0, to.z);
  };
  /** The ends of the path to glide to from x, z, in turn: to the one further away and back to the other, where the way
   *  there is free; else to the nearer one, the other and back; undefined where neither way is free. */
  const pathLegs = (p: { x: number; z: number }) => {
    const [far, near] = ends(p) as [Vector3, Vector3];
    return way(p, far) ? [far, near] : way(p, near) ? [near, far, near] : undefined;
  };
  /** A spot on dry ground RUN_UP m out from the pond's shore with a free way to it from the feet and on straight to the
   *  shore, and from where the board stops there to the path (pathLegs: where the next round starts): on the
   *  side of the path's south end, else the nearest turned from there. */
  const approach = (p: { x: number; z: number; radius: number }) => {
    const toward = Math.atan2(SOUTH.x - p.x, SOUTH.z - p.z);
    for (let k = 0; k <= 36; k++) for (const sign of k ? [1, -1] : [1]) {
      const a = toward + sign * k * Math.PI / 36, out = { x: Math.sin(a), z: Math.cos(a) };
      let r = p.radius * 0.5;
      while (r < p.radius * 3 && world.heightAt(p.x + out.x * r, p.z + out.z * r) <= level()) r += 0.1;
      const at = { x: p.x + out.x * (r + RUN_UP), z: p.z + out.z * (r + RUN_UP) }, stop = way(at, p, true);
      if (stop && way(player.feet, at) && pathLegs(stop)) return new Vector3(at.x, 0, at.z);
    }
    return expect(false, `no free way from ${player.feet.x.toFixed(1)}, ${player.feet.z.toFixed(1)} to the pond's shore and back`) as never;
  };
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
      const wet = after("enterWater"), knocked = after("boardOff");
      let low = "", top = 0, hover = [Infinity, -Infinity], along = 0, t = 0, still = 0;
      const path = pathLegs(player.feet) ?? expect(false, `no free way from the hoverboard at ${player.feet.x.toFixed(1)}, ${player.feet.z.toFixed(1)} to the path`) as never;
      const legs: [Vector3 | (() => Vector3) | undefined, string][] = [...path.map((end) => [end, "path"] as [Vector3, string]),
        [pond && (() => approach(pond)), "meadow"], [pond && new Vector3(pond.x, 0, pond.z), "pond"]];
      try {
        for (const [where, leg] of legs) {
          if (!where) break;
          const to = typeof where === "function" ? where() : where, from = player.feet.clone();
          want.to = to;
          for (still = 0; ;) {
            const was = player.feet.clone(), dt = await frame();
            t += dt;
            expect(t < 40, `glided for 40 s, still at ${player.feet.x.toFixed(1)}, ${player.feet.z.toFixed(1)}`);
            expect(player.riding && !knocked(), "fell off the hoverboard on the way");
            const step = Math.hypot(player.feet.x - was.x, player.feet.z - was.z);
            if (leg === "path") along += step;
            if (dt > 0) top = Math.max(top, step / dt);
            const over = player.feet.y - world.heightAt(player.feet.x, player.feet.z);
            if (over < hover[0]!) low = `${player.feet.x.toFixed(2)}, ${player.feet.z.toFixed(2)} at ${t.toFixed(2)} s on the ${leg}, ${player.motion.grounded ? "on" : "off"} the ground`;
            hover = [Math.min(hover[0]!, over), Math.max(hover[1]!, over)];
            still = step < 0.002 ? still + dt : 0;
            if (leg === "path" && Math.hypot(to.x - player.feet.x, to.z - player.feet.z) < 1.5) break;
            if (leg === "meadow" && (to.x - player.feet.x) * (to.x - from.x) + (to.z - player.feet.z) * (to.z - from.z) < THERE * Math.hypot(to.x - from.x, to.z - from.z)) break; // up to the spot, across the way
            if (leg === "pond" && still > 0.6) break; // at the shore: it stops there
          }
          if (leg !== "pond") expect(!wet(), `went into the water gliding along the ${leg}`);
        }
      } finally { want.to = undefined; }
      expect(along > ALONG, `glided ${along.toFixed(1)} m along the path, not over ${ALONG}`);
      expect(top > RUN_SPEED, `glided at ${top.toFixed(2)} m/s at most, no faster than running (${RUN_SPEED} m/s)`);
      expect(hover[0]! > board.hover - OFF && hover[1]! < board.hover + OFF, `the feet were ${hover[0]!.toFixed(2)} … ${hover[1]!.toFixed(2)} m over the ground (lowest at ${low}), not about ${board.hover}`);
      if (pond) {
        const ahead = { x: player.feet.x + Math.sin(player.facing), z: player.feet.z + Math.cos(player.facing) };
        expect(!wet() && !player.afloat, "glided into the pond: the hoverboard went over the water");
        expect(world.heightAt(player.feet.x, player.feet.z) > level(), "stopped, but over the water");
        expect(world.heightAt(ahead.x, ahead.z) < level(), `stopped at ${player.feet.x.toFixed(1)}, ${player.feet.z.toFixed(1)}, not at the shore`);
      }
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
