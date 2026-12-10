// Meeting another beaver: a visitor, a Bot (../visitor.ts), joins the Tour's world over the network as any client
// does and stands on the land near the building site. The beaver walks up to it as a player who spots someone. On
// the way the visitor is a Remote with its name tag; Tab's Players list names it; when the beaver is within a few
// metres the visitor turns to it and says hello, in a bubble over its head and in the chat log. Then it leaves, and
// its Remote, tag and place in the list go. Two tours share the Tour's world, so the station looks only at its own
// visitor, by its id and the name the server gave it; it never counts Remotes nor expects the last line of the log.
// What it checks is what the page shows (HUD controls by name), and where the Remote is drawn (window.net.drawn).
//
// Bumping into a beaver: a visitor walks a few metres over the land, as the stream's copy of the tour's page does on
// its way to a tree, and stops. The beaver walks straight at it and is stopped by it, where it is drawn: another
// beaver is solid there and nowhere else (src/features/net/remote-body.ts; its capsule once flew on metres past it
// along its way and stayed, an unseen wall in front of tree 0 in the tour, issue 176).
//
// Another coat: every player's beaver wears a coat of its own, from its name (src/beaver/coat.ts). A visitor joins
// and the beaver walks up beside it, as in Meeting; the visitor's Remote wears the coat its name (as the server gave
// it) gives, another than the beaver's own, which is its own name's (today's chestnut while it has none). Then the
// camera holds still a couple of metres from the visitor's side, near enough for every layer of its fur, its back,
// belly and head in the picture.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { coatOf } from "../../../beaver/coat.ts";
import type { Beaver } from "../../../contracts.ts";
import { RADIUS } from "../../../player/index.ts";
import { POND } from "../../../world/terrain.ts";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";
import { visit } from "../visitor.ts";

/** What the net feature puts on window for tools (src/features/net/index.ts); only the part the tour needs. */
interface NetDebug {
  connected: boolean;
  me: number;
  /** The name the server knows this player by ("" before it is known). */
  name: string;
  remotes: Map<number, { name: string; beaver?: Beaver }>;
  drawn(id: number): { x: number; z: number; facing: number; faces: number } | undefined;
}

/** Where a visitor stands, by its id: on the land between the spawn and the building site, off the dam and the shop. */
const SPOTS = [{ x: 0.3, z: 2.3 }, { x: -0.5, z: 1.9 }, { x: 1.0, z: 2.9 }];
const NAME = "Visitor", HELLO = "Hello!";
const GREET = 3.5; // m: the beaver this near, the visitor greets it
const STOP = 2; // m short of the visitor the beaver stops
const FACES = 0.3; // rad the drawn Remote may be off the beaver when it faces it
/** The ways a bumped visitor walks: north over the land south of the building site, two lanes so another tour's
 *  visitor walks beside it; it stops at the north end. The beaver comes at it from the west. */
const LANES = [-0.4, -1.6].map((z) => ({ from: { x: 1.2, z: z - 3 }, to: { x: 1.2, z }, beaver: { x: -1.3, z } }));
const BUMP = 0.6; // m from the visitor's middle within which the beaver ends, stopped by it (touching: two radii and a gap)
/** Where the beaver stands to see a visitor's coat: south of the Trading Post, open grass to the south behind it. */
const LOOKOUT = { x: 1.6, z: -3 };
/** Where a visitor stands from the beaver to show its coat (m): a little ahead (south) and to one side, seen past the
 *  beaver from the camera at CAMERA m behind it (north, the nearest it goes), about 15° off the middle. */
const AHEAD = { x: -0.7, z: -0.6 }, CAMERA = 2;
const TURNED = 0.5; // rad the visitor turns from side on towards the camera: its belly too
const FULL_FUR = 3; // m: within this every layer of a beaver's fur is drawn (src/beaver/fur.ts)
const CHEST = 0.5; // m over the feet: the visitor's middle

/** A coat as a beaver wears it, to compare and to print. */
const worn = (b: Beaver) => ({ colour: b.coat, ...b.hair });
const same = (a: ReturnType<typeof worn>, b: ReturnType<typeof worn>) =>
  [...a.colour, a.length, a.thickness, a.guard].every((v, i) => Math.abs(v - [...b.colour, b.length, b.thickness, b.guard][i]!) < 1e-6);
const show = (c: ReturnType<typeof worn>) => `[${c.colour.map((v) => v.toFixed(3)).join(", ")}] length ${c.length.toFixed(2)} thickness ${c.thickness.toFixed(2)}`;

export const meeting = (kit: Kit): Station[] => {
  const { player, world, stage, live, want, wait, until, walkTo, expect, hudText, press, frame, beaver } = kit;
  const shown = (name: string) => !!stage.hud.getControlByName(name)?.isVisible;
  const players = () => hudText("players-list").split("\n");
  /** The Players list while Tab is held. */
  const listed = async () => {
    press("Tab", "keydown");
    try { await frame(); await frame(); return players(); } finally { press("Tab", "keyup"); }
  };
  return [
    ["Meet a beaver", async () => {
      const net = (window as { net?: NetDebug }).net;
      if (!net?.connected) return skip("no connection to a server");
      if (!stage.hud.getControlByName("players-list")) return skip("no HUD");
      const visitor = await visit(NAME);
      const { id, name } = visitor, tag = `name-${id}`, bubble = `said-${id}`;
      try {
        const spot = SPOTS[id % SPOTS.length]!, at = { ...spot, y: world.heightAt(spot.x, spot.z) };
        visitor.stand(at, Math.atan2(POND.x - at.x, POND.z - at.z)); // looking out over the pond
        await until(() => !!net.drawn(id), 5, `the visitor (${name}, id ${id}) never appeared as a Remote`);
        expect(net.remotes.get(id)?.name === name, `the visitor's Remote is named "${net.remotes.get(id)?.name}", not "${name}"`);

        // Up to it from where the beaver stands, the last metres walked.
        const dx = at.x - player.feet.x, dz = at.z - player.feet.z, d = Math.hypot(dx, dz);
        const stop = { x: at.x - (dx / d) * STOP, z: at.z - (dz / d) * STOP };
        await walkTo(stop.x, stop.z, { near: 0.4, limit: 40, hop: true });
        await until(() => shown(tag) && hudText(tag) === name, 3, () => `near the visitor its tag reads "${hudText(tag)}" (${shown(tag) ? "shown" : "hidden"}), not "${name}"`);

        const list = await listed();
        expect(list.includes(name), `Tab held, the Players list reads "${list.join(" / ")}", without "${name}"`);

        // The visitor sees the beaver come near from its state messages, as any client would; then it turns and greets.
        const near = () => { const b = visitor.seen(net.me); return b && Math.hypot(b.x - at.x, b.z - at.z) < GREET ? b : undefined; };
        await until(() => !!near(), 3, () => `the beaver stands ${Math.hypot(player.feet.x - at.x, player.feet.z - at.z).toFixed(1)} m from the visitor, and the visitor never heard it come near`);
        const beaver = near()!;
        visitor.face(Math.atan2(beaver.x - at.x, beaver.z - at.z));
        visitor.say(HELLO);
        await until(() => (net.drawn(id)?.faces ?? Infinity) < FACES, 4, () => `the visitor stays turned ${net.drawn(id)?.faces.toFixed(2)} rad away from the beaver`);
        await until(() => shown(bubble) && hudText(bubble) === HELLO, 3, () => `the visitor's bubble reads "${hudText(bubble)}" (${shown(bubble) ? "shown" : "hidden"}), not "${HELLO}"`);
        const line = `${name}: ${HELLO}`;
        await until(() => hudText("chat-log").split("\n").includes(line), 2, () => `the chat log reads "${hudText("chat-log").split("\n").slice(-3).join(" / ")}", without "${line}"`);
        if (live) await wait(4); // the stream reads the bubble before the visitor goes
      } finally { visitor.close(); }

      await until(() => !net.remotes.has(id) && !stage.hud.getControlByName(tag), 5, () => `the visitor left, and its ${net.remotes.has(id) ? "Remote" : `tag "${hudText(tag)}"`} stays`);
      // Another visitor of the same name may have come in since (another tour): only those still here may be listed.
      const after = await listed(), still = [...net.remotes.values()].filter((r) => r.name === name).length;
      expect(after.filter((n) => n === name).length <= still, `the visitor left, and the Players list still reads "${after.join(" / ")}"`);
    }],
    ["Bump into a beaver", async () => {
      const net = (window as { net?: NetDebug }).net ?? skip("no server: no other beaver can come");
      await until(() => net.connected, 10, "never joined the server");
      const visitor = await visit(NAME);
      const { id, name } = visitor;
      // The lane no other beaver is on (another tour's visitor or beaver, a player), the first if both are free.
      const others = [...net.remotes.keys()].filter((r) => r !== id).flatMap((r) => net.drawn(r) ?? []);
      const crowd = (l: (typeof LANES)[number]) => others.filter((o) => o.x > l.beaver.x - 1 && o.x < l.from.x + 1 && o.z > l.from.z - 1 && o.z < l.to.z + 1).length;
      const lane = [...LANES].sort((a, b) => crowd(a) - crowd(b))[0]!;
      const on = (k: number) => {
        const x = lane.from.x + (lane.to.x - lane.from.x) * k, z = lane.from.z + (lane.to.z - lane.from.z) * k;
        return { x, y: world.heightAt(x, z), z };
      };
      const facing = Math.atan2(lane.to.x - lane.from.x, lane.to.z - lane.from.z);
      try {
        // Its walk: a step every tenth of a second, 3 m; then it stands at the end of its lane, looking on along it.
        for (let k = 0; k <= 1.001; k += 0.05) { visitor.stand(on(k), facing); await wait(0.1); }
        const end = on(1), away = () => { const d = net.drawn(id); return d ? Math.hypot(d.x - end.x, d.z - end.z) : Infinity; };
        await until(() => away() < 0.05, 5, () => `the visitor (${name}, id ${id}) stopped at ${end.x}, ${end.z}, and is drawn ${away().toFixed(2)} m from there`);

        // The beaver a few steps west of it, then straight at it, as a player walks up to someone and bumps into them.
        await walkTo(lane.beaver.x, lane.beaver.z, { near: 0.3, limit: 20, hop: true });
        const at = () => Math.hypot(player.feet.x - end.x, player.feet.z - end.z);
        let nearest = at();
        want.to = new Vector3(end.x, 0, end.z);
        try {
          // Until it has stood half a second against whatever stopped it (at most 8 s).
          for (let t = 0, still = 0; still < 0.5 && t < 8;) {
            const dt = await frame();
            t += dt;
            nearest = Math.min(nearest, at());
            still = Math.hypot(player.velocity.x, player.velocity.z) < 0.05 ? still + dt : 0;
          }
        } finally { want.to = undefined; }
        expect(nearest > RADIUS, `walked into the visitor: its middle came ${nearest.toFixed(2)} m from the visitor's, where it is drawn`);
        // What stops it is the visitor: straight ahead, its near side a radius before its middle.
        const toward = new Vector3(end.x - player.feet.x, 0, end.z - player.feet.z).normalize();
        const hit = stage.physics.ray(player.feet.add(new Vector3(0, 0.4, 0)), toward, 2);
        const side = hit ? Math.hypot(hit.point.x - end.x, hit.point.z - end.z) : Infinity;
        const ahead = hit ? `${hit.body?.transformNode.name ?? "a collider"} at ${hit.point.x.toFixed(2)}, ${hit.point.z.toFixed(2)}, ${side.toFixed(2)} m from the visitor's middle` : "nothing";
        expect(at() < BUMP, `walking at the visitor it stopped ${at().toFixed(2)} m from it, at ${player.feet.x.toFixed(2)}, ${player.feet.z.toFixed(2)}, held up short of it (ahead: ${ahead})`);
        expect(Math.abs(side - RADIUS) < 0.1, `against the visitor, the first thing ahead is ${ahead}, not its side`);
      } finally { visitor.close(); }
    }, "Meet a beaver"],
    ["Another coat", async () => {
      const net = (window as { net?: NetDebug }).net;
      if (!net?.connected) return skip("no connection to a server");
      const visitor = await visit(NAME);
      const { id, name } = visitor;
      const distance = player.camera.distance;
      try {
        const spot = SPOTS[id % SPOTS.length]!, land = (x: number, z: number) => ({ x, y: world.heightAt(x, z), z });
        visitor.stand(land(spot.x, spot.z), 0);
        await until(() => !!net.drawn(id) && !!net.remotes.get(id)?.beaver, 8, `the visitor (${name}, id ${id}) never appeared as a Remote with its beaver`);
        const remote = net.remotes.get(id)!, theirs = worn(remote.beaver!), mine = worn(beaver);
        expect(remote.name === name, `the visitor's Remote is named "${remote.name}", not "${name}"`);
        const given = coatOf(name);
        expect(same(theirs, given), `the visitor "${name}" wears ${show(theirs)}, not its name's coat ${show(given)}`);
        const own = coatOf(net.name);
        expect(same(mine, own), `the beaver ${net.name ? `"${net.name}"` : "without a name"} wears ${show(mine)}, not ${net.name ? "its name's coat" : "today's chestnut"} ${show(own)}`);
        expect(!same(theirs, mine), `the visitor "${name}" wears the beaver's own coat ${show(mine)}`);

        // Up to it, as a player who wants a closer look: just short of it and to one side, so that from behind the
        // beaver the camera sees the visitor beside it. The visitor steps to where the beaver stopped, side on.
        await walkTo(LOOKOUT.x, LOOKOUT.z, { near: 0.3, limit: 40, hop: true });
        if (player.camera.view === "first-person") return; // the coat shows only where the beaver is in the picture
        const at = land(player.feet.x + AHEAD.x, player.feet.z + AHEAD.z);
        const camera = { x: player.feet.x, z: player.feet.z + CAMERA }, toCamera = Math.atan2(camera.x - at.x, camera.z - at.z);
        visitor.stand(at, toCamera - Math.PI / 2 + TURNED);
        player.camera.yaw = 0; // the camera north of the beaver, looking south
        player.camera.zoom(CAMERA / player.camera.distance); // as near as it goes
        const chest = new Vector3(at.x, at.y + CHEST, at.z), near = () => Vector3.Distance(stage.camera.globalPosition, chest);
        await until(() => near() < FULL_FUR && Math.hypot((net.drawn(id)?.x ?? Infinity) - at.x, (net.drawn(id)?.z ?? Infinity) - at.z) < 0.05, 4,
          () => `beside the visitor, the camera stays ${near().toFixed(2)} m from it: its fur is not drawn in full`);
        await wait(live ? 5 : 1.5); // the picture: the visitor's coat close up
      } finally {
        visitor.close();
        player.camera.zoom(distance / player.camera.distance);
      }
    }, "Meet a beaver"],
  ];
};
