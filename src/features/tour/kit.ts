// What the tour's stations play with (src/features/tour/stations): the beaver's own way in (want), waiting in the
// game's time, walking and reaching, the events that happened, and the dam work in parts. index.ts makes one Kit, hands
// it to every station file, and drives it: resume(dt) once a picture lets every waiter go on.
//
// A station file destructures what it uses at its top. One thing is written through the kit itself, not a copy:
// kit.usedUp (read by the round loop: the tour's world has no wood left).
import { Scalar } from "@babylonjs/core/Maths/math.scalar.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { TextBlock } from "@babylonjs/gui";
import type { Stick } from "../../contracts.ts";
import type { Game } from "../../game.ts";
import type { GameEvents } from "../../events.ts";
import type { Offer } from "../../player/index.ts";
import { newInput, type Input } from "../../player/input.ts";
import { REST_TIME } from "../../player/stamina.ts";
import type { SkyState } from "../sky/index.ts";
import { CACHE, LODGE, live as standing, SLOTS, STICKS, type BuildState } from "../build/rules.ts";
import { FIRST_RIM } from "../../world/terrain.ts";
import type { BiteReport } from "../build/tree.ts";
import { isEnabled } from "../../physics.ts";
import { aroundHill } from "./way.ts";
import { FALL, HOLD, RISE } from "../lantern/stow.ts";

export const STUCK_TIME = 2.5; // s: moving less than STUCK_MOVE in this long means something is in the way
export const STUCK_MOVE = 0.25; // m
const JUMP_HOLD = 0.3; // s: Space held this long gives the full jump (let go early, it rises less)
export const BITES = [[0.15, "shallow"], [0.8, "deep"]] as const; // how deep the Bite is when fell() looks at it
const HOP = 1.5; // m: in fast mode a way to the next thing longer than this is jumped over (teleport), but the last metre

/** What the build feature puts on window for tools (src/features/build/index.ts); only the part the tour needs. */
export interface BuildDebug {
  state: BuildState;
  dam: { frame: { origin: Vector3; across: Vector3 }; lodgeAt: Vector3; cacheAt: Vector3 };
  fill(n: number): number;
  /** Gnaws tree i down at once (the bites it takes, then the fall), as any beaver in the world may. */
  fell(i: number): boolean;
  views: Map<number, { trunkLine(): { from: Vector3; along: Vector3 } | undefined; biteReport(): BiteReport }>;
  saplings: Map<number, unknown>;
  /** The tree E would gnaw where the beaver stands; undefined: none. */
  gnaws: number | undefined;
  age(i: number, seconds: number): number | false;
  split(i: number): boolean;
  reset(): void;
}
/** Thrown by skip(): the station does not apply now (no pond, the dam is full); not a failure. */
export class Skip extends Error {}
export function skip(why: string): never { throw new Skip(why); }
const fmt = (v: Vector3) => `${v.x.toFixed(1)}, ${v.z.toFixed(1)}`;

const NAMES = ["footstep", "jump", "land", "bounce", "enterWater", "leaveWater", "pickup", "treeFalls", "treeLands", "treeSplits", "stickPlaced", "damFinished", "tailSlap", "startled", "trumpet", "deerTouched", "goodTraded", "coinsChanged", "canoeIn", "canoeOut", "boardOn", "boardOff", "flightStart", "flightEnd", "raceStart", "buoyPassed", "lap", "raceFinish", "raceAbandon", "cyclopsRise", "cyclopsBlink", "cyclopsSink", "flagLit", "flagBurnt", "droppingLeft", "droppingsWashed"] as const;
export type EventName = (typeof NAMES)[number];

/** The tour's helpers: everything a station needs besides the game's own modules. */
export interface Kit {
  game: Game;
  player: Game["player"];
  world: Game["world"];
  stage: Game["stage"];
  beaver: Game["beaver"];
  /** ?tour=fast: the world runs faster than real time, long ways are hopped over. */
  fast: boolean;
  /** ?tour=live: real-time activities for the stream, never with named stations. */
  live: boolean;
  /** The stations named in the address (?station=Name, repeated), in order; empty for the whole tour. */
  requested: string[];
  /** What the tour holds down, read once per physics step: where to walk (to; side: a step aside), run, the keys. */
  want: { to: Vector3 | undefined; side: number; run: number; jump: boolean; act: boolean; slap: boolean; dive: boolean; crawl: boolean };
  /** No wood left in the tour's world (set by fetchStick): the round loop starts it anew. */
  readonly usedUp: boolean;
  /** The next frame of the world; its dt. */
  frame(): Promise<number>;
  /** Calls look once every physics step (the fast tour takes several a frame), until the function returned is called. */
  everyStep(look: () => void): () => void;
  /** The next picture drawn, also while paused (frame() waits for the world): what the scene's active meshes say
   *  was drawn is of this picture. A frame of the world is not a picture: with ?fps=24 (the agents' and OBS views,
   *  docs/agents/rendering.md) the world runs on at the display's rate between them. */
  paint(): Promise<unknown>;
  /** Seconds of the game's time. */
  wait(seconds: number): Promise<void>;
  /** Until done() is true; throws why (or what why() writes then) after limit s. */
  until(done: () => boolean, limit: number, why: string | (() => string)): Promise<void>;
  /** Stands until the beaver's stamina is full again, as a player does before a run it means to make. */
  rest(): Promise<void>;
  /** Holds a key the tour's input has for hold s. */
  tap(key: "act" | "jump" | "slap", hold?: number): Promise<void>;
  /** A keyboard event on window, as a person's key. */
  press(code: string, type: "keydown" | "keyup"): void;
  /** A key pressed and let go. */
  key(code: string): void;
  /** m on the ground from the beaver's feet to x, z. */
  flat(x: number, z: number): number;
  /** What is in front of the beaver on the way to x, z, for a stuck message: "; in the way: …" ("" when x, z is here). */
  inTheWay(x: number, z: number): string;
  walkTo(x: number, z: number, options?: { run?: number; near?: number; arrived?: () => boolean; limit?: number; hop?: boolean }): Promise<void>;
  /** Walks to where(attempt) (up to three tries) until E offers `action`; with `text`, only that offer: walking past
   *  another thing with the same action (the lightbulb's cord on the way to the canoe) does not stop it. there: only
   *  where it also says so (the trading post's spot of one good, not the one beside it). */
  reach(action: Offer["action"], where: (attempt: number) => { x: number; z: number }, hop?: boolean, text?: string, there?: () => boolean): Promise<void>;
  /** The last of each event the tour counts. */
  last: Partial<GameEvents>;
  /** Throws why unless ok. */
  expect(ok: boolean, why: string): void;
  /** A check whether the event has happened since this call. */
  after(name: EventName): () => boolean;
  /** How many of the event have happened since this call. */
  since(name: EventName): () => number;
  /** The text of a HUD TextBlock by name, "" if none. */
  hudText(name: string): string;
  build(): BuildDebug | undefined;
  /** build(), or skip the station. */
  needBuild(): BuildDebug;
  pond: Game["world"]["pond"];
  /** game.sky, or skip the station. */
  sky(): SkyState;
  /** m south of the pond's middle to swim to (clear of the lodge). */
  clear(): number;
  standingTrees(b: BuildDebug): number[];
  /** Gnaws tree i down from the clearing's side, checking its Bite shallow and deep, until it lands. When another
   *  beaver fells it first, on the way there, it fells `next` instead (default: the nearest standing tree; undefined:
   *  none, it fails). Down already when it is called (another beaver felled it, or broke it into wood too), the same.
   *  Resolves to the tree it felled. */
  fell(i: number, next?: () => number | undefined): Promise<number>;
  /** Plays another beaver in the tour's world: the trees it fells inside play are another beaver's to fell(), as are
   *  those another page fells (a bot, the stream's copy of this page). */
  other<T>(play: () => T): T;
  /** Gnaws lying tree i into wood. theirs: another beaver may break it into wood first (on the way, or before); then
   *  its wood lies there all the same and this resolves, false. Without, that fails. True: this beaver broke it. */
  split(i: number, theirs?: boolean): Promise<boolean>;
  /** Sticks lying about, not in the hand nor built in. */
  loose(): Stick[];
  pickUp(): Promise<void>;
  fetchStick(): Promise<void>;
  buildUpTo(upTo: number, lodge: boolean): Promise<void>;
  /** Wedges sticks into the food cache (dived for, by its pile) until the dam, lodge and cache hold `upTo`. */
  stockUpTo(upTo: number): Promise<void>;
  regrowing(): { i: number; what: "stands" | "lies" | "sapling" } | undefined;
  /** For index.ts only: lets every waiter go on with this frame's dt. */
  resume(dt: number): void;
}

export const createKit = (game: Game, mode: string, requested: string[]): Kit => {
  const { player, world, stage, events, beaver } = game, fast = mode === "fast";
  // Named stations are a test, never the live stream.
  const live = mode === "live" && !requested.length;
  const build = () => (window as { build?: BuildDebug }).build;

  // ---- what the tour wants, read once per physics step like any other device ----
  const want = { to: undefined as Vector3 | undefined, side: 0, run: 0, jump: false, act: false, slap: false, dive: false, crawl: false };
  const lookers = new Set<() => void>();
  const everyStep = (look: () => void) => { const mine = () => look(); lookers.add(mine); return () => void lookers.delete(mine); };
  player.keys.add({
    read(into: Input) {
      for (const look of lookers) look();
      Object.assign(into, newInput(), { run: want.run, jump: want.jump, act: want.act, slap: want.slap, dive: want.dive, crawl: want.crawl });
      if (!want.to) return into;
      const d = new Vector3(want.to.x - player.feet.x, 0, want.to.z - player.feet.z);
      if (d.lengthSquared() < 1e-4) return into;
      d.normalize();
      if (want.side) d.set(-d.z * want.side, 0, d.x * want.side); // a step aside, around what is in the way
      // Back into the camera's terms (src/player/index.ts: forward is the camera's look, x to its right).
      const fx = -Math.sin(player.camera.yaw), fz = -Math.cos(player.camera.yaw);
      into.move.y = d.x * fx + d.z * fz;
      into.move.x = -d.x * fz + d.z * fx;
      return into;
    },
  });

  // ---- waiting, in the game's own time: update() hands every waiter the frame's dt ----
  let waiters: ((dt: number) => void)[] = [];
  const frame = () => new Promise<number>((done) => waiters.push(done));
  const paint = () => new Promise((done) => stage.scene.onAfterRenderObservable.addOnce(done));
  const wait = async (seconds: number) => { for (let t = 0; t < seconds;) t += await frame(); };
  const until = async (done: () => boolean, limit: number, why: string | (() => string)) => {
    for (let t = 0; !done();) if ((t += await frame()) > limit) throw new Error(typeof why === "string" ? why : why());
  };
  const tap = async (key: "act" | "jump" | "slap", hold = 0.15) => { want[key] = true; await wait(hold); want[key] = false; };
  const press = (code: string, type: "keydown" | "keyup") => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  const key = (code: string) => { press(code, "keydown"); press(code, "keyup"); };
  const flat = (x: number, z: number) => Math.hypot(x - player.feet.x, z - player.feet.z);

  /** What a stuck beaver has in front of it on the way to x, z: the nearest collider a ray from its body meets within a
   *  metre, low and high, for the stuck message ("" when nothing is there). */
  const inTheWay = (x: number, z: number) => {
    const d = new Vector3(x - player.feet.x, 0, z - player.feet.z);
    if (d.lengthSquared() < 1e-4) return "";
    d.normalize();
    const hits = [0.1, 0.25, 0.45].flatMap((up) => stage.physics.ray(player.feet.add(new Vector3(0, up, 0)), d, 1) ?? []);
    const near = hits.sort((a, c) => a.distance - c.distance)[0];
    // A loose thing by the mesh it carries (a crate, a log, a stick), anything else by its node (solid, remote body).
    const node = near?.body?.transformNode, name = node?.name === "loose" ? node.getChildMeshes()[0]?.name ?? "loose" : node?.name;
    return near ? `; in the way: ${name ?? "a collider"} at ${fmt(near.point)}, ${near.distance.toFixed(2)} m ahead` : "; nothing in the way within 1 m";
  };

  /** Walks (or runs) to x, z until near it or `arrived` says so; round the hill where straight on climbs its steep
   *  ground (way.ts). Stuck the first time on the way, it jumps forward (over
   *  a log, a lying trunk); stuck again, it steps aside, round what is too tall to jump. hop: in
   *  fast mode the way is not what is tested, so it starts HOP metres short of the goal instead. */
  const walkTo = async (x: number, z: number, { run = 0, near = 0.4, arrived = (): boolean => false, limit = 40, hop = false } = {}) => {
    const away = flat(x, z);
    if (fast && hop && away > HOP) {
      const k = 1 - HOP / away, hx = player.feet.x + (x - player.feet.x) * k, hz = player.feet.z + (z - player.feet.z) * k;
      const facing = Math.atan2(x - hx, z - hz);
      player.teleport(hx, world.heightAt(hx, hz), hz, facing);
      player.camera.yaw = facing + Math.PI;
    }
    // Straight on up the hill's steep side (from a stick that rolled down there), it goes round the hill first.
    const via = flat(x, z) > near && !arrived() ? aroundHill(player.feet, { x, z }) : undefined;
    if (via) await walkTo(via.x, via.z, { run, near: 0.8, arrived, limit, hop: false });
    want.to = new Vector3(x, 0, z);
    want.run = run;
    let t = 0, since = 0, from = player.feet.clone(), dodges = 0, jumped = false;
    try {
      while (!arrived() && flat(x, z) > near) {
        const dt = await frame();
        if ((t += dt) > limit) throw new Error(`stuck at ${fmt(player.feet)} on the way to ${x.toFixed(1)}, ${z.toFixed(1)}${inTheWay(x, z)}`);
        if ((since += dt) < STUCK_TIME) continue;
        const blocked = Vector3.Distance(player.feet, from) < STUCK_MOVE;
        if (blocked && !jumped) {
          // A player's jump, walking on: the game's own rules say whether it goes up (not afloat, busy or slapping).
          jumped = true;
          want.jump = true;
          await wait(JUMP_HOLD);
          want.jump = false;
        } else if (blocked) {
          // Right, left, right…, each step aside longer than the last, so it gets round a wide thing or out of a corner.
          want.side = dodges % 2 ? -1 : 1;
          await wait(0.9 * (1 + (dodges++ >> 1)));
          want.side = 0;
        }
        since = 0;
        from = player.feet.clone();
      }
    } finally { want.to = undefined; want.side = 0; want.run = 0; want.jump = false; }
  };

  /** Goes to what `where` points at until E would do `action` there. where is asked anew for every try (try 0, 1,
   *  2): a stick or a fallen trunk may have rolled on since. gone: what it went for is no longer there to do (another
   *  beaver did it first); then it stops on the way, and the caller says what next. */
  const reach = async (action: Offer["action"], where: (attempt: number) => { x: number; z: number }, hop = false, text?: string, there = () => true, gone = () => false) => {
    const offers = () => { const o = player.offer(); return o?.action === action && (text === undefined || o.text === text) && there(); }, done = () => offers() || gone();
    let stuck = "";
    for (let attempt = 0; attempt < 3 && !done(); attempt++) {
      const at = where(attempt);
      await walkTo(at.x, at.z, { near: 0.2, arrived: done, limit: 15, hop: hop && attempt === 0 }).catch((e: Error) => { stuck = `; ${e.message}`; });
    }
    if (gone()) return;
    expect(offers(), `could not get to where E would ${text ? `"${text}"` : action} (E would: ${text ? `"${player.offer()?.text ?? "nothing"}"` : player.offer()?.action ?? "nothing"}${action === "gnaw" || action === "split" ? ` tree ${build()?.gnaws}` : ""}${stuck})`);
  };

  const rest = () => until(() => player.stamina >= 1, REST_TIME * 1.5, () => `stood ${REST_TIME * 1.5} s, its stamina came back only to ${player.stamina.toFixed(2)}`);

  // ---- what happened: counts and the last of each event ----
  const count = {} as Record<EventName, number>, last: Partial<GameEvents> = {};
  for (const name of NAMES) {
    count[name] = 0;
    events.on(name, (e) => { count[name]++; (last as Record<string, unknown>)[name] = e; });
  }
  const byTree = { treeFalls: new Map<number, number>(), treeLands: new Map<number, number>(), treeSplits: new Map<number, number>() };
  for (const name of ["treeFalls", "treeLands", "treeSplits"] as const) events.on(name, ({ tree }) => void byTree[name].set(tree, (byTree[name].get(tree) ?? 0) + 1));
  // Falls another beaver made: told by the server, or played by a station (other()). The rest are this beaver's.
  const theirFalls = new Map<number, number>();
  let playingOther = false;
  events.on("buildChange", ({ change: c, remote }) => { if (c.type === "fell" && (remote || playingOther)) theirFalls.set(c.tree, (theirFalls.get(c.tree) ?? 0) + 1); });
  const other = <T,>(play: () => T): T => { playingOther = true; try { return play(); } finally { playingOther = false; } };
  /** Whether another beaver felled tree i since this was asked. */
  const felledByOther = (i: number) => { const n = theirFalls.get(i) ?? 0; return () => (theirFalls.get(i) ?? 0) > n; };
  /** Whether tree i fell (landed, split) since this was asked: another beaver in the tour's world may fell others. */
  const treeAfter = (name: keyof typeof byTree, i: number) => { const n = byTree[name].get(i) ?? 0; return () => (byTree[name].get(i) ?? 0) > n; };
  const expect = (ok: boolean, why: string) => { if (!ok) throw new Error(why); };
  const since = (name: EventName) => { const n = count[name]; return () => count[name] - n; };
  const after = (name: EventName) => { const n = since(name); return () => n() > 0; };
  const hudText = (name: string) => (stage.hud.getControlByName(name) as TextBlock | null)?.text ?? "";

  // ---- dam work, in parts the stations share: fell a tree, gnaw it into wood, pick up a stick, build it in ----
  const needBuild = () => build() ?? skip("no build feature");
  const pond = world.pond, sky = () => game.sky ?? skip("no sky feature");
  // m south of the pond's middle to swim to: the lodge rises in the middle once the dam holds (and the pond is full).
  const clear = () => (build()?.state.dam.length ?? 0) >= SLOTS ? 1.8 : 0;
  /** Trees standing now in the first clearing round the pond, the first ones or grown back, nearest the building site
   *  first. The far meadow's trees are left for players: wood from there is a long walk, and the dam work stays short. */
  const standingTrees = (b: BuildDebug) => {
    const site = world.site!, from = (i: number) => Math.hypot(world.trees![i]!.place.x - site.x, world.trees![i]!.place.z - site.z);
    const near = (i: number) => Math.hypot(world.trees![i]!.place.x, world.trees![i]!.place.z) < FIRST_RIM;
    return world.trees!.map((_, i) => i).filter((i) => near(i) && standing(b.state.trees[i])?.fell === undefined && !!standing(b.state.trees[i])).sort((a, c) => from(a) - from(c));
  };
  /** The tree to fell instead when another beaver fells the one it is going to: the nearest standing. */
  const nextStanding = () => standingTrees(needBuild())[0];
  const fell = async (i: number, next: () => number | undefined = nextStanding): Promise<number> => {
    const tree = world.trees![i]!;
    // From the side facing the clearing's middle, as build.at(i) does, so it falls outwards.
    const out = new Vector3(-tree.place.x, 0, -tree.place.z).normalize();
    const stand = tree.place.add(out.scale(tree.radius + 0.35));
    // Another beaver in the tour's world (the stream's copy of this page plays the same tour, nearest tree first)
    // may fell it while this one is on its way: then it lies, and E offers to gnaw it into wood, never to fell it.
    // Seen falling (or down already: lying, or gone into wood since the trees standing were counted), this beaver goes
    // for the next tree, as a player would.
    const taken = treeAfter("treeFalls", i), down = () => { const t = standing(build()?.state.trees[i]); return taken() || t?.fell !== undefined || !t; };
    const nextTree = (when: string) => {
      const j = next();
      expect(j !== undefined && j !== i, `tree ${i}: another beaver felled it ${when}, and no other tree stands`);
      return fell(j!, next);
    };
    // Up to this tree, not the first one E would gnaw on the way (a neighbour a step behind it).
    await reach("gnaw", (attempt) => attempt ? tree.place : stand, true, undefined, () => build()?.gnaws === i, down).catch((e: Error) => { throw new Error(`tree ${i}: ${e.message}`); });
    if (down()) return nextTree("on the way");
    // This tree's fall and landing only: another beaver in the tour's world (a player, the stream's copy of this page
    // playing the same tour) fells others meanwhile. It may gnaw this one beside this beaver too, and take the last
    // bite: then the fall, the rest and the wood are its own (they may come in one message, so the rest is never
    // seen here), and this beaver goes for the next tree.
    const falls = treeAfter("treeFalls", i), lands = treeAfter("treeLands", i), theirs = felledByOther(i);
    want.act = true;
    try {
      // The Bite while it deepens, shallow and then deep: drawn, outwards, its rims over the bark's clip, the bark
      // around it whole and opaque (also with the Clear view fading the leaves in the way).
      // shortcut: with long pictures (?slow=150) the deep Bite may first be seen at depth 1.00, the moment before the
      // fall, and fails there (fresh wood inwards, a gap at its rims); upgrade when the Bite's geometry at full depth is fixed.
      for (const [depth, name] of BITES) {
        await until(() => falls() || (build()?.views.get(i)?.biteReport().depth ?? 0) >= depth, 15, `gnawed tree ${i} for 15 s, its Bite never got ${name}`);
        if (theirs()) break;
        expect(!falls(), `tree ${i} fell before its Bite was seen ${name}`);
        await paint(); // the picture of this moment, which the report reads what was drawn from
        checkBite(i, name);
      }
      await until(falls, 15, `gnawed tree ${i} for 15 s, it still stands`);
    } finally { want.act = false; }
    if (theirs()) return nextTree("while this one gnawed it");
    // A crown caught in another tree, or a slow tall one, comes to rest without the "landed" moment; the build feature
    // lays every falling tree to rest within 10 s (tree.ts step), so either ends the fall.
    await until(() => lands() || !!standing(build()?.state.trees[i])?.rest, 12, "the tree fell but never landed nor came to rest");
    // Lying, not still upright on its stump: a tree at rest after 10 s counts as fallen, however it stands.
    const along = build()?.views.get(i)?.trunkLine()?.along;
    expect(!along || along.y < 0.6, `tree ${i} came to rest still standing (its trunk ${(Math.acos(Math.min(1, along?.y ?? 1)) * 180 / Math.PI).toFixed(0)}° off upright)`);
    return i;
  };
  const checkBite = (i: number, name: string) => {
    const r = needBuild().views.get(i)?.biteReport();
    expect(!!r, `tree ${i} is gnawed, yet no tree view shows its Bite`);
    const { wood, rims, bark } = r!, at = `the ${name} Bite (${r!.depth.toFixed(2)}) of tree ${i}`;
    expect(wood.shown, `${at}: its fresh wood is hidden or see-through`);
    expect(wood.placed && wood.drawn, `${at}: its fresh wood is not drawn (bounds off the trunk, or culled from the picture)`);
    expect(wood.outward, `${at}: its fresh wood faces inwards, unseen from outside the trunk`);
    expect(rims.covered, `${at}: a gap between its rims (${rims.low.toFixed(3)} … ${rims.high.toFixed(3)}) and the bark's clip (${rims.clipLow.toFixed(3)} … ${rims.clipHigh.toFixed(3)})`);
    expect(bark.some((b) => b.above) && bark.some((b) => !b.above), `${at}: ${bark.length} pieces of bark, not one above and one below`);
    expect(bark.every((b) => b.shown), `${at}: bark above or below it is hidden`);
    expect(bark.every((b) => b.opaque), `${at}: bark above or below it is faded see-through`);
  };
  const split = async (i: number, theirs = false) => {
    const b = needBuild();
    // Gone into wood by another beaver's teeth (a stump now, or grown back: nothing of it lies there any more).
    const wood = treeAfter("treeSplits", i), gone = () => theirs && (wood() || standing(b.state.trees[i])?.fell === undefined);
    // Only a tree lying still can be gnawed (build: the "rest" change); one leaning on another may never be.
    await until(() => gone() || !!standing(b.state.trees[i])?.rest, 8, `tree ${i} never came to rest after its fall (leaning on something?)`);
    if (gone()) return false;
    // The nearest point of the trunk as it lies now, a little off its foot; then further along it. Hopped to in the
    // fast tour: walked from the spawn, the way leads over the building site, and its crates end up pushed in front
    // of the Calendar board.
    await reach("split", (attempt) => {
      const { from, along } = b.views.get(i)?.trunkLine() ?? { from: world.trees![i]!.place, along: new Vector3() };
      return from.add(along.scale(attempt || Scalar.Clamp(Vector3.Dot(player.feet.subtract(from), along), 0.3, 2)));
    }, true, undefined, () => b.gnaws === i, gone);
    if (gone()) return false;
    const splits = treeAfter("treeSplits", i);
    want.act = true;
    try { await until(splits, 10, "gnawed the lying tree for 10 s, still whole"); } finally { want.act = false; }
    return true;
  };
  const loose = () => world.sticks.filter((s) => isEnabled(s.body) && s !== player.carrying);
  /** Picks up the nearest stick; one that cannot be got at (under a log) is left for the next, as a player would, and
   *  not tried again on this page (a kept world may hold many such). */
  const passed = new Set<Stick>();
  const pickUp = async () => {
    const away = (s: Stick) => flat(s.body.transformNode.position.x, s.body.transformNode.position.z);
    for (let tries = 0; ; tries++) {
      const sticks = loose().filter((s) => !passed.has(s)).sort((a, c) => away(a) - away(c));
      if (!sticks.length) throw new Error(passed.size ? "no stick lies anywhere that can be got at" : "no stick lies about");
      try { await reach("pickup", (attempt) => sticks[Math.min(attempt, sticks.length - 1)]!.body.transformNode.position, true); break; } catch (e) {
        sticks.slice(0, 3).forEach((s) => passed.add(s));
        if (tries >= 2) throw e;
      }
    }
    // A good in the paw goes back into the backpack first (Player.hold), a whole reach over the shoulder.
    const picked = after("pickup"), first = player.hold?.full ? RISE + HOLD + FALL : 0;
    await tap("act");
    await until(picked, 2 + first, "pressed E at a stick, nothing in the hand");
  };
  // The sticks left may all lie where no beaver gets at them (under a log, in deep water): then a tree is felled for
  // wood. A tree grown back gives only the sticks that are not in the dam (build/rules.ts, used), late in a world's
  // days none at all: then the next tree. With no tree left that gives one the tour's world is used up, started
  // anew after the round.
  let usedUp = false;
  /** A stick into the hand: one lying about, or, when none can be got at, from a tree felled and gnawed into wood. */
  const fetchStick = async () => {
    if (player.carrying) return;
    let why = "no stick lies about";
    if (loose().length) {
      try { return await pickUp(); } catch (e) { why = (e as Error).message; }
    }
    // The nearest tree standing now, counted anew each time: while this beaver fells and gnaws one, another beaver in
    // the tour's world may take the next.
    for (let i = nextStanding(); i !== undefined; i = nextStanding()) {
      await split(await fell(i), true);
      if (loose().some((s) => !passed.has(s))) return pickUp();
    }
    usedUp = true;
    skip(`no wood left: ${why}, no tree gives a stick`);
  };
  /** Builds sticks into the dam (or onto the lodge) until it holds `upTo`, fetching each; checks every stick goes in
   *  and the moments a player sees: half a dam, the dam finished, the lodge standing. */
  const buildUpTo = async (upTo: number, lodge: boolean) => {
    const b = needBuild();
    while (b.state.dam.length < upTo) {
      await fetchStick();
      const { origin, across } = b.dam.frame, to = origin.subtract(across.scale(1.25)), from = b.dam.lodgeAt.subtract(across.scale(1.7));
      await reach("build", (attempt) => lodge ? (attempt ? b.dam.lodgeAt : from) : attempt ? origin : to, true);
      const placed = after("stickPlaced"), finished = after("damFinished"), n = b.state.dam.length + 1;
      await tap("act");
      await until(placed, 3, `pressed E at the ${lodge ? "lodge" : "dam"}, no stick placed`);
      expect(b.state.dam.length === n, `the dam and lodge hold ${b.state.dam.length} sticks, not ${n}`);
      const moment = n * 2 === SLOTS ? "Half a dam!" : n === SLOTS ? "The dam holds!" : n === SLOTS + LODGE ? "The lodge stands!" : "";
      if (moment) await until(() => hudText("announcement").startsWith(moment), 2, `${n} sticks in, but no "${moment}" on screen`);
      if (n === SLOTS) expect(finished(), "the dam's last stick went in, the dam never finished");
    }
  };
  const stockUpTo = async (upTo: number) => {
    const b = needBuild(), depth = () => (player.waterLevel ?? 0) - player.feet.y;
    while (b.state.dam.length < upTo) {
      await fetchStick();
      const at = b.dam.cacheAt;
      await walkTo(at.x, at.z, { near: 0.5, limit: 40, hop: true });
      expect(player.afloat && !!player.carrying, "swam out over the cache, yet not afloat with a stick");
      const placed = after("stickPlaced"), k = b.state.dam.length + 1;
      want.dive = true;
      try {
        await until(() => player.offer()?.action === "build", 8, `dived by the cache (${depth().toFixed(1)} m deep), E would ${player.offer()?.action ?? "do nothing"}`);
        expect(player.offer()!.text === "Wedge into cache", `E offers "${player.offer()!.text}" by the cache`);
        await tap("act");
        await until(placed, 3, "pressed E by the cache, no stick wedged in");
      } finally { want.dive = false; }
      expect(b.state.dam.length === k && last.stickPlaced!.place.y < (player.waterLevel ?? 0) - 2, `the cache holds ${b.state.dam.length - SLOTS - LODGE} sticks, not ${k - SLOTS - LODGE}, or not on the bed`);
      const line = `Stock the food cache: ${k - SLOTS - LODGE} of ${CACHE}`;
      await until(() => hudText("goals").includes(line), 2, `the goals do not say "${line}"`);
      if (k === STICKS) await until(() => hudText("announcement").startsWith("The cache is stocked!"), 2, "the cache's last stick went in, no \"The cache is stocked!\" on screen");
      await until(() => !player.diving && depth() < 0.45, 6, "let go of C, it never came up");
    }
  };
  /** What regrows: a tree grown back standing (to fell), or lying (to gnaw into wood), else a sapling on a stump. */
  const regrowing = () => {
    const b = build();
    let found: { i: number; what: "stands" | "lies" | "sapling" } | undefined;
    for (const [key, t] of Object.entries(b?.state.trees ?? {})) {
      const i = +key, g = t.split ? t.grown : undefined;
      if (g?.fell === undefined && g) return { i, what: "stands" as const };
      if (g?.rest) found = { i, what: "lies" };
      else if (!g && t.split && b!.saplings.has(i)) found ??= { i, what: "sapling" };
    }
    return found;
  };

  const resume = (dt: number) => {
    const now = waiters;
    waiters = [];
    for (const done of now) done(dt);
  };

  return {
    game, player, world, stage, beaver, fast, live, requested, want,
    get usedUp() { return usedUp; },
    frame, everyStep, paint, other, wait, until, rest, tap, press, key, flat, inTheWay, walkTo, reach, last, expect, after, since, hudText,
    build, needBuild, pond, sky, clear, standingTrees, fell, split, loose, pickUp, fetchStick, buildUpTo, stockUpTo, regrowing, resume,
  };
};
