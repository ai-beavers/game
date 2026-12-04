// Canoeing: the canoe on the pond's bank near the spawn. With empty paws beside it E offers "Get in"; in it, the move
// keys paddle it over the pond (never swimming, always at the water's level) round the lodge to the far bank, where E
// gets the beaver out onto dry ground. In it the beaver paddles up behind the Canoe elephant on his round of the pond:
// he stops, raises his trunk and trumpets once, and not again while it stays near him.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";

/** What the canoe feature puts on window for tools (src/features/canoe/index.ts); only the part the tour needs. */
interface CanoeDebug { place: { x: number; z: number; heading: number }; bank: { x: number; z: number }; riding: boolean }
/** What the life feature puts on window (src/features/life/index.ts); only the part the tour needs. */
interface LifeDebug {
  elephant: { x: number; z: number; heading: number; trunk: number; trumpeted: boolean };
  elephantCanoe: { x: number; y: number; z: number; heading: number };
}
type P = { x: number; z: number };
/** The outline of a 2 m hull lying at p with this heading: points along its middle line and its half beam there, 0.3 m
 *  amidships narrowing to bow and stern as the canoe's (src/features/canoe/hull.ts). */
const hullOf = (p: P, heading: number) => Array.from({ length: 17 }, (_, i) => {
  const u = -1 + i / 8;
  return { x: p.x + Math.sin(heading) * u, z: p.z + Math.cos(heading) * u, w: 0.3 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.4)), 0.55) };
});
/** m of water between two hulls' sides; negative: one through the other. */
const apart = (a: (P & { w: number })[], b: (P & { w: number })[]) => Math.min(...a.flatMap((p) => b.map((q) => Math.hypot(p.x - q.x, p.z - q.z) - p.w - q.w)));

export const canoeing = (kit: Kit): Station[] => {
  const { player, world, want, frame, until, tap, expect, after, last, pond, walkTo, reach, build } = kit;
  /** Into the canoe wherever it lies: beside its stern, on its left, else its right. */
  const getIn = async (canoe: CanoeDebug) => {
    const place = canoe.place, f = { x: Math.sin(place.heading), z: Math.cos(place.heading) };
    const beside = (side: number) => ({ x: place.x - f.x * 0.6 + f.z * 0.65 * side, z: place.z - f.z * 0.6 - f.x * 0.65 * side });
    await reach("use", (attempt) => beside(attempt % 2 ? -1 : 1), true, "Get in");
    const sat = after("canoeIn");
    await tap("act");
    await until(sat, 2, "pressed E at the canoe, the beaver never got in");
  };
  return [
    ["Paddle a canoe", async () => {
      if (!pond) return skip("no pond");
      const canoe = (window as { canoe?: CanoeDebug }).canoe ?? skip("no canoe feature");
      if (player.afloat) await walkTo(world.spawn.x, world.spawn.z, { arrived: () => !player.afloat, limit: 40 });
      expect(!player.carrying, "wanted to start with empty paws, a stick in them");
      // 1. Up to the canoe, beside its stern (on the bank where it lies after a reload).
      const place = canoe.place, f = { x: Math.sin(place.heading), z: Math.cos(place.heading) };
      const beside = (side: number) => ({ x: place.x - f.x * 0.6 + f.z * 0.65 * side, z: place.z - f.z * 0.6 - f.x * 0.65 * side });
      await reach("use", (attempt) => beside(attempt % 2 ? -1 : 1), true, "Get in"); // its left, else its right
      // 2. E offers "Get in"; in it goes.
      expect(player.offer()?.text === "Get in", `beside the canoe E would "${player.offer()?.text}", not "Get in"`);
      const sat = after("canoeIn");
      await tap("act");
      await until(sat, 2, "pressed E at the canoe, the beaver never got in");
      expect(player.riding, "got into the canoe, but the player does not ride");
      expect(player.offer()?.text === "Get out", `in the canoe E would "${player.offer()?.text}", not "Get out"`);
      // 3. Paddle round the lodge in the middle to the far bank: across from the bank it lies on after a reload, or back
      // there when it was left across (a round before).
      const start = player.feet.clone(), wet = after("enterWater"), centre = new Vector3(pond.x, 0, pond.z);
      const home = new Vector3(canoe.bank.x, 0, canoe.bank.z), atHome = Vector3.Distance(home, new Vector3(place.x, 0, place.z)) < pond.radius;
      const away = centre.subtract(home).normalize(), aside = new Vector3(-away.z, 0, away.x);
      const middle = build()?.dam.lodgeAt ?? centre, via = middle.add(aside.scale(2));
      const far = atHome ? centre.add(away.scale(pond.radius + 1.5)) : home;
      let off = 0, still = 0, t = 0;
      try {
        for (const [to, last] of [[via, false], [far, true]] as const) {
          want.to = to;
          for (still = 0; ;) {
            const dt = await frame();
            t += dt;
            expect(t < 60, `paddled for 60 s, still at ${player.feet.x.toFixed(1)}, ${player.feet.z.toFixed(1)}`);
            expect(player.riding, "fell out of the canoe on the way");
            off = Math.max(off, Math.abs(player.feet.y - (player.waterLevel ?? 0)));
            const speed = Math.hypot(player.velocity.x, player.velocity.z);
            still = speed < 0.03 ? still + dt : 0;
            if (!last && Math.hypot(to.x - player.feet.x, to.z - player.feet.z) < 0.8) break;
            if (last && still > 0.6 && t > 2) break; // at the shore: the canoe stops there
          }
        }
      } finally { want.to = undefined; }
      const went = Math.hypot(player.feet.x - start.x, player.feet.z - start.z);
      expect(went > pond.radius, `paddled ${went.toFixed(1)} m, not across the pond (${pond.radius} m)`);
      expect(!wet(), "swam on the way: the canoe was left behind");
      expect(off < 0.15, `left the water's level by ${off.toFixed(2)} m on the way`);
      // 4. E by the far bank: out onto dry ground.
      const out = after("canoeOut");
      await tap("act");
      await until(out, 2, "pressed E in the canoe, the beaver never got out");
      expect(last.canoeOut!.outcome === "bank", `by the bank it got out into the ${last.canoeOut!.outcome}`);
      expect(!player.riding, "got out, but the player still rides");
      await until(() => player.motion.grounded && !player.afloat, 1.5, `out on the bank, but not standing on dry ground (afloat: ${player.afloat}; feet ${player.feet.x.toFixed(2)}, ${player.feet.y.toFixed(2)}, ${player.feet.z.toFixed(2)}, ground ${world.heightAt(player.feet.x, player.feet.z).toFixed(2)}, canoe ${canoe.place.x.toFixed(2)}, ${canoe.place.z.toFixed(2)})`);
    }, "Canoeing"],
    ["Meet the canoe elephant", async () => {
      if (!pond) return skip("no pond");
      const canoe = (window as { canoe?: CanoeDebug }).canoe ?? skip("no canoe feature");
      const life = (window as { life?: LifeDebug }).life;
      if (!life?.elephant) return skip("no Canoe elephant");
      const e = life.elephant, centre = { x: pond.x, z: pond.z };
      if (player.afloat) await walkTo(world.spawn.x, world.spawn.z, { arrived: () => !player.afloat, limit: 40 });
      expect(!player.carrying, "wanted to start with empty paws, a stick in them");
      // 1. Into the canoe. Should the beaver have come near him already (on the way to it), it goes off along the
      // shore and back first, so that he is ready to notice it again.
      if (e.trumpeted) {
        const out = Math.atan2(e.z - centre.z, e.x - centre.x) + Math.PI, r = pond.radius + 4;
        await walkTo(centre.x + Math.cos(out) * r, centre.z + Math.sin(out) * r, { arrived: () => !e.trumpeted, limit: 60 });
      }
      // Every picture from here: he floats at the water's level, his hull never meets the canoe's; and each trumpet,
      // with how far the beaver was from him then (on the small pond he may hear it already as it gets in).
      let off = 0, dry = Infinity, nearest = Infinity, raised = 0, t = 0, worst = "";
      const met: number[] = [], heard = kit.game.events.on("trumpet", () => void met.push(Math.hypot(e.x - player.feet.x, e.z - player.feet.z)));
      const look = () => {
        const his = life.elephantCanoe, level = world.waterLevel;
        off = Math.max(off, Math.abs(his.y - level));
        dry = Math.min(dry, level - world.heightAt(his.x, his.z));
        raised = Math.max(raised, e.trunk);
        if (canoe.riding) {
          const gap = apart(hullOf(his, his.heading), hullOf(canoe.place, canoe.place.heading));
          if (gap < nearest) { nearest = gap; worst = `t ${t.toFixed(1)}: his ${his.x.toFixed(2)}, ${his.z.toFixed(2)} (${his.heading.toFixed(2)}), brain ${e.x.toFixed(2)}, ${e.z.toFixed(2)}, canoe ${canoe.place.x.toFixed(2)}, ${canoe.place.z.toFixed(2)} (${canoe.place.heading.toFixed(2)})`; }
        }
      };
      const stopLooking = kit.everyStep(look);
      const step = async (limit: number, why: string) => {
        t += await frame();
        expect(t < limit, why);
        expect(player.riding, "fell out of the canoe on the way");
      };
      // 2. Along the ring (clear of the lodge), on the side of him it is on, up to a place a little inside his notice:
      // he stops, the trunk goes up, he trumpets. Too near his hull, it backs off, as a player would.
      const ring = 2.5, angle = (p: P) => Math.atan2(p.z - centre.z, p.x - centre.x);
      const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
      const away = () => Math.hypot(e.x - player.feet.x, e.z - player.feet.z);
      const near = () => {
        const his = life.elephantCanoe, gap = apart(hullOf(his, his.heading), hullOf(canoe.place, canoe.place.heading));
        if (gap < 0.4) return new Vector3(player.feet.x * 2 - e.x, 0, player.feet.z * 2 - e.z);
        const side = Math.sign(turn(angle(player.feet) - angle(e))) || 1, to = angle(e) + side * 0.92, gap2 = turn(to - angle(player.feet));
        const a = Math.abs(gap2) > 0.5 ? angle(player.feet) + Math.sign(gap2) * 0.5 : to;
        const at = { x: centre.x + Math.cos(a) * ring, z: centre.z + Math.sin(a) * ring };
        return Math.hypot(at.x - player.feet.x, at.z - player.feet.z) > 0.3 ? new Vector3(at.x, 0, at.z) : undefined;
      };
      try {
        // A canoe left lying on him (paddled there without heed of him, a station before) he first paddles clear of.
        await until(() => apart(hullOf(life.elephantCanoe, life.elephantCanoe.heading), hullOf(canoe.place, canoe.place.heading)) > 0.2, 30,
          "the Canoe elephant never got clear of the canoe lying on him");
        nearest = Infinity;
        // And, as he goes round, it lets him get a few metres off before it gets in: then it paddles up to him.
        const offCanoe = () => Math.hypot(e.x - canoe.place.x, e.z - canoe.place.z) > 4.2;
        for (let waited = 0; !offCanoe() && waited < 45;) waited += await frame();
        await getIn(canoe);
        while (!met.length || away() > 2.9) {
          want.to = near();
          await step(90, `paddled after the Canoe elephant for 90 s, ${met.length} trumpets: the beaver ${away().toFixed(1)} m from him`);
        }
        // 3. Stays by him for a while as he paddles on: no second trumpet.
        for (let stay = t + 8; t < stay;) {
          want.to = near();
          await step(120, "stayed by the Canoe elephant too long");
          expect(away() < 5, `lost him while staying by him: ${away().toFixed(1)} m off`);
        }
      } finally { want.to = undefined; heard(); stopLooking(); }
      expect(met.length === 1, `he trumpeted ${met.length} times for one visit, not once`);
      expect(met[0]! < 3.2, `he trumpeted with the beaver ${met[0]!.toFixed(1)} m off, not close by`);
      expect(raised > 0.9, `he trumpeted, but his trunk rose only to ${raised.toFixed(2)}`);
      expect(off < 0.02, `his canoe left the water's level by ${off.toFixed(2)} m`);
      expect(dry > 0.2, `his canoe came into water ${dry.toFixed(2)} m deep: on the shore`);
      expect(nearest > 0, `his hull went ${(-nearest).toFixed(2)} m into the canoe's: through it (${worst})`);
      expect(last.trumpet!.place.y > world.waterLevel, "the trumpet came from under the water");
      // 4. Out, and back to the bank.
      const out = after("canoeOut");
      await tap("act");
      await until(out, 2, "pressed E in the canoe, the beaver never got out");
      if (player.afloat) await walkTo(canoe.bank.x, canoe.bank.z, { arrived: () => !player.afloat, limit: 40 });
    }, "Canoeing"],
  ];
};
