// The Shop: walk to it, in through the doorway, Use at the counter, buy the cheapest Outfit there is and wear it,
// then put the default look back on. The Shark, the dearest: bought the same way, its hood in place of the felt hat,
// its fin standing up over the head, and taken off again for the hat. Fish, the same way: the fish hat on the crown,
// its mouth ahead over the brow and its tail fin up behind, and off again for the hat. Raccoon, the same way: the
// raccoon hood over the crown, its two ears up on either side and its mask band ahead over the brow, and off again
// for the hat. Christmas, the same way: the Christmas hat on the crown, its tip flopped back with the pompom highest,
// and off again for the hat. Played through input as a person would; only the Experience to pay with is
// given to the tour's own saved game (building enough sticks first is too slow for the fast tour).
// Pick a class: at the same counter, Swimmer, then a swim across the pond timed; Gnawer, then a tree gnawed down with
// its bites timed and counted and gnawed into wood (left lying, it would block a neighbour's foot for good); then back
// to no class.
// The Calendar board beside it: walk up the path to it, read the week it shows with Build Fridays and the House of AI
// events the tour gives it (as a test it plays without the network; live, the real ones), and find it solid over its
// whole width.
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Look } from "../../../contracts.ts";
import { BITE_TIME, bitesToFell, live as standing } from "../../build/rules.ts";
import { measure } from "../../build/tree.ts";
import { beaverClass, DEFAULT, OUTFITS, type ShopState } from "../../shop/rules.ts";
import { SWIM_SPEED } from "../../../player/state.ts";
import type { HouseEvent } from "../../shop/feed.ts";
import { BUILD_FRIDAYS, dayKey, span, type CalendarEntry, type CalendarWeek } from "../../shop/week.ts";
import { skip, type Kit } from "../kit.ts";
import { SINK, skull } from "./hat.ts";
import type { Station } from "../live.ts";

/** What the shop feature puts on window for tools (src/features/shop/index.ts); only the part the tour needs. */
interface ShopDebug {
  state: ShopState;
  give(n: number): number;
  reset(): ShopState;
  door(out?: number): Vector3;
  counter(): Vector3;
  sign(): Vector3;
  calendar: {
    week: CalendarWeek; events: readonly HouseEvent[]; give(events: HouseEvent[]): boolean;
    front(d: number, along?: number): Vector3; toBoard(p: { x: number; z: number }): { x: number; z: number };
  };
}

const same = (a: Look, b: Look) => (a.headwear ?? "felt") === (b.headwear ?? "felt") && [...a.shirt, ...a.hat].every((v, i) => Math.abs(v - [...b.shirt, ...b.hat][i]!) < 1e-3);

export const shopping = (kit: Kit): Station[] => {
  const { beaver, player, world, game, want, live, frame, wait, until, walkTo, reach, tap, key, expect, hudText, pond, clear, needBuild, standingTrees, fell, split } = kit;
  const panel = () => document.querySelector<HTMLDialogElement>("dialog#shop-panel");
  const button = (label: string) => panel()?.querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`) ?? null;
  // The Experience there is to spend, as the Shopkeeper's panel shows it (the player card shows the level instead).
  const experience = () => Number(/(\d+) Experience/.exec(hudText("shop-experience"))?.[1] ?? NaN);
  /** Over land to the doorway (hopped over in the fast tour), in, and Use at the counter: the panel opens. */
  const toCounter = async (shop: ShopDebug) => {
    const door = shop.door(1.6);
    await walkTo(door.x, door.z, { near: 0.5, limit: 90, hop: true });
    if (live) await wait(3);
    const inside = shop.door(-1.5);
    await walkTo(inside.x, inside.z, { near: 0.5, limit: 20 });
    await reach("use", () => shop.counter());
    expect(!panel()?.open, "the shop panel is open before Use was pressed");
    await tap("act");
    await until(() => !!panel()?.open, 2, "pressed Use at the counter, no shop panel opened");
    if (live) await wait(2);
  };
  const closePanel = async () => {
    key("Escape");
    await until(() => !panel()?.open, 2, "Escape did not close the shop panel");
    expect(!kit.stage.paused, "Escape on the shop panel opened the pause menu as well");
  };
  /** Out of the shop the way it came in, through the doorway: straight from the counter it walks into the wall. */
  const leave = async (shop: ShopDebug) => {
    const inside = shop.door(-1.5), out = shop.door(2.5);
    await walkTo(inside.x, inside.z, { near: 0.5, limit: 20 });
    await walkTo(out.x, out.z, { near: 0.6, limit: 20 });
  };
  /** Presses the class's button in the open panel and sees it marked current, on the player card too, for free. */
  const pickClass = async (shop: ShopDebug, name: string) => {
    const had = experience(), choice = button(`Choose ${name}`);
    expect(!!choice && !choice.disabled, `no button to choose ${name} in the panel (or it is greyed out)`);
    choice!.click();
    await until(() => !!button(`Current: ${name}`), 2, `chose ${name}, the panel does not mark it current`);
    expect(!button(`Choose ${name}`), `${name} is still offered to choose after choosing it`);
    const level = () => hudText("player-level");
    const card = name === "No class" ? /^LV \d+$/ : new RegExp(`^LV \\d+ · ${name}$`);
    await until(() => card.test(level()), 2, () => `chose ${name}, the player card reads "${level()}"`);
    expect(experience() === had, `choosing ${name} changed the Experience from ${had} to ${experience()}`);
    expect((beaverClass(shop.state.class)?.name ?? "No class") === name, `chose ${name}, the saved class is ${shop.state.class}`);
    if (live) await wait(2);
  };
  /** Game seconds since started, counted frame by frame (the fast tour runs FAST times real time). */
  const clock = () => {
    const c = { t: 0, on: true };
    void (async () => { while (c.on) c.t += await frame(); })();
    return c;
  };
  return [
    ["Buy an outfit", async () => {
      const shop = (window as { shop?: ShopDebug }).shop ?? skip("no shop feature");
      // The cheapest Outfit not owned yet; with all bought, the tour's saved game starts its wardrobe anew.
      if (OUTFITS.every((o) => shop.state.owned.includes(o.id))) shop.reset();
      const pick = OUTFITS.filter((o) => !shop.state.owned.includes(o.id)).sort((a, b) => a.price - b.price)[0]!;
      if (shop.state.experience < pick.price) shop.give(pick.price - shop.state.experience);
      const had = shop.state.experience, lookBefore = beaver.look;

      // Over land to the doorway (hopped over in the fast tour); live, a pause there before going in.
      await toCounter(shop);
      expect(experience() === had, `the HUD shows ${experience()} Experience, the player has ${had}`);

      const buy = button(`Buy ${pick.name}`);
      expect(!!buy && !buy.disabled, `no button to buy ${pick.name} in the panel (or it is greyed out)`);
      buy!.click();
      await until(() => experience() === had - pick.price, 2, `bought ${pick.name} for ${pick.price}: Experience went from ${had} to ${experience()}`);
      expect(shop.state.owned.includes(pick.id) && shop.state.wearing === pick.id, `${pick.name} is not owned and worn after buying it`);
      expect(!!button(`Wearing ${pick.name}`), `the panel does not say ${pick.name} is worn`);
      const look = beaver.look;
      expect(same(look, pick) && !same(look, lookBefore), `the beaver's shirt and hat did not change to ${pick.name}'s colours`);
      if (live) await wait(3);

      // Back to the default look, for free.
      const classic = OUTFITS.find((o) => o.id === DEFAULT)!;
      button(`Wear ${classic.name}`)?.click();
      await until(() => same(beaver.look, classic), 2, "Wear on the default look did not bring its colours back");
      expect(experience() === had - pick.price, "wearing the default look cost Experience");
      expect(shop.state.wearing === DEFAULT && !!button(`Wearing ${classic.name}`), "the default is not worn after choosing it");
      expect(!!button(`Wear ${pick.name}`), `${pick.name} is not kept to wear again after taking it off`);
      await closePanel();
      if (live) {
        const out = shop.door(2.5);
        await walkTo(out.x, out.z, { near: 0.6, limit: 20 });
      }
    }, "Shopping"],
    ["Wear the shark suit", async () => {
      const shop = (window as { shop?: ShopDebug }).shop ?? skip("no shop feature");
      const shark = OUTFITS.find((o) => o.id === "shark") ?? skip("no Shark outfit"), classic = OUTFITS.find((o) => o.id === DEFAULT)!;
      if (shop.state.owned.includes(shark.id) || shop.state.wearing !== DEFAULT) shop.reset(); // bought in an earlier round: the wardrobe anew
      if (shop.state.experience < shark.price) shop.give(shark.price - shop.state.experience);
      const had = shop.state.experience;
      const head = beaver.root.getDescendants(false, (n) => n.name === "head")[0] ?? skip("the beaver has no head bone");
      const part = (name: string) => beaver.root.getChildMeshes(false).find((m) => m.name === name && m.parent === head);
      const hood = part("hood"), felt = part("hat"), raccoon = part("raccoon hood"), christmas = part("christmas hat");
      expect(!!raccoon && !!christmas, `the beaver's head has no ${raccoon ? "" : "raccoon hood"}${!raccoon && !christmas ? " and no " : ""}${christmas ? "" : "Christmas hat"}`);
      expect(!!hood && !!felt, `the beaver's head has ${hood ? "" : "no hood"}${!hood && !felt ? " and " : ""}${felt ? "" : "no felt hat"}`);
      const shown = (m: AbstractMesh) => m.isEnabled() && m.isVisible;
      expect(shown(felt!) && !shown(hood!) && !shown(raccoon!) && !shown(christmas!), "before the Shark the beaver does not wear its felt hat alone");

      await toCounter(shop);
      const buy = button(`Buy ${shark.name}`);
      expect(!!buy && !buy.disabled, `no button to buy ${shark.name} for ${had} Experience (or it is greyed out)`);
      buy!.click();
      await until(() => experience() === had - shark.price, 2, `bought the Shark: Experience went from ${had} to ${experience()}, not down by ${shark.price}`);
      expect(!!button(`Wearing ${shark.name}`), "the panel does not say the Shark is worn");
      expect(same(beaver.look, shark) && beaver.look.headwear === "hood", "the beaver's look is not the Shark's: hood, slate shirt and grey hood");
      expect(shown(hood!) && !shown(felt!) && !shown(raccoon!) && !shown(christmas!), `wearing the Shark the hood is ${shown(hood!) ? "shown" : "hidden"}, the felt hat ${shown(felt!) ? "shown" : "hidden"}, the raccoon hood ${shown(raccoon!) ? "shown" : "hidden"} and the Christmas hat ${shown(christmas!) ? "shown" : "hidden"}`);
      // The hood's highest point, its fin, stands above every bit of the beaver's own head.
      const highest = (m: AbstractMesh, skinned: boolean) => {
        const data = m.getPositionData(skinned, skinned), world = m.computeWorldMatrix(true), at = new Vector3();
        let top = -Infinity;
        for (let i = 0; data && i < data.length; i += 3) top = Math.max(top, Vector3.TransformCoordinatesFromFloatsToRef(data[i]!, data[i + 1]!, data[i + 2]!, world, at).y);
        return top;
      };
      const crown = Math.max(...beaver.root.getChildMeshes(false).filter((m) => !!m.skeleton).map((m) => highest(m, true)));
      const fin = highest(hood!, false);
      expect(fin > crown + 0.1, `the hood's highest point is ${(fin - crown).toFixed(3)} m above the top of the beaver's head, not its fin standing up`);
      if (live) { // the panel closed a while, for the stream to see the shark, then open again at the counter
        await closePanel();
        await wait(5);
        await reach("use", () => shop.counter());
        await tap("act");
        await until(() => !!panel()?.open, 2, "pressed Use at the counter again, no shop panel opened");
      }

      // Classic again, for free: the felt hat back, the hood off.
      button(`Wear ${classic.name}`)?.click();
      await until(() => same(beaver.look, classic), 2, "Wear Classic did not bring the default look back");
      expect(beaver.look.headwear === "felt" && shown(felt!) && !shown(hood!) && !shown(raccoon!) && !shown(christmas!), `wearing Classic the hood is ${shown(hood!) ? "shown" : "hidden"}, the felt hat ${shown(felt!) ? "shown" : "hidden"}, the raccoon hood ${shown(raccoon!) ? "shown" : "hidden"} and the Christmas hat ${shown(christmas!) ? "shown" : "hidden"}`);
      expect(experience() === had - shark.price, `wearing Classic changed the Experience to ${experience()}`);
      expect(!!button(`Wear ${shark.name}`), "the Shark is not kept to wear again after taking it off");
      await closePanel();
    }, "Shopping"],
    ["Wear the fish hat", async () => {
      const shop = (window as { shop?: ShopDebug }).shop ?? skip("no shop feature");
      const fish = OUTFITS.find((o) => o.id === "fish") ?? skip("no Fish outfit"), classic = OUTFITS.find((o) => o.id === DEFAULT)!;
      if (shop.state.owned.includes(fish.id) || shop.state.wearing !== DEFAULT) shop.reset(); // bought in an earlier round: the wardrobe anew
      if (shop.state.experience < fish.price) shop.give(fish.price - shop.state.experience);
      const had = shop.state.experience;
      const head = beaver.root.getDescendants(false, (n) => n.name === "head")[0] as TransformNode | undefined ?? skip("the beaver has no head bone");
      const part = (name: string) => beaver.root.getChildMeshes(false).find((m) => m.name === name && m.parent === head);
      const hat = part("fish hat"), hood = part("hood"), felt = part("hat"), raccoon = part("raccoon hood"), christmas = part("christmas hat");
      expect(!!hat && !!hood && !!felt && !!raccoon && !!christmas, `the beaver's head lacks ${[hat ? "" : "the fish hat", hood ? "" : "the hood", felt ? "" : "the felt hat", raccoon ? "" : "the raccoon hood", christmas ? "" : "the Christmas hat"].filter(Boolean).join(", ")}`);
      const shown = (m: AbstractMesh) => m.isEnabled() && m.isVisible;
      const worn = () => `the fish hat ${shown(hat!) ? "shown" : "hidden"}, the felt hat ${shown(felt!) ? "shown" : "hidden"}, the hood ${shown(hood!) ? "shown" : "hidden"}, the raccoon hood ${shown(raccoon!) ? "shown" : "hidden"}, the Christmas hat ${shown(christmas!) ? "shown" : "hidden"}`;
      expect(shown(felt!) && !shown(hat!) && !shown(hood!) && !shown(raccoon!) && !shown(christmas!), `before Fish the beaver does not wear its felt hat alone: ${worn()}`);

      await toCounter(shop);
      const buy = button(`Buy ${fish.name}`);
      expect(!!buy && !buy.disabled, `no button to buy ${fish.name} for ${had} Experience (or it is greyed out)`);
      buy!.click();
      await until(() => experience() === had - fish.price, 2, `bought Fish: Experience went from ${had} to ${experience()}, not down by ${fish.price}`);
      expect(!!button(`Wearing ${fish.name}`), "the panel does not say Fish is worn");
      expect(same(beaver.look, fish) && beaver.look.headwear === "fish", "the beaver's look is not Fish's: the fish hat, the teal shirt and the olive-silver fish");
      expect(shown(hat!) && !shown(felt!) && !shown(hood!) && !shown(raccoon!) && !shown(christmas!), `wearing Fish: ${worn()}`);

      // Where the fish sits, in the head's own frame (x across, y up, z ahead), against the skull measured from the coat.
      head.computeWorldMatrix(true);
      const toHead = head.getWorldMatrix().clone().invert(), world = hat!.computeWorldMatrix(true), data = hat!.getPositionData(false, false)!, at = new Vector3();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, front = -Infinity, tip = new Vector3(0, -Infinity, 0);
      for (let i = 0; i < data.length; i += 3) {
        Vector3.TransformCoordinatesFromFloatsToRef(data[i]!, data[i + 1]!, data[i + 2]!, world, at);
        Vector3.TransformCoordinatesToRef(at, toHead, at);
        minX = Math.min(minX, at.x); maxX = Math.max(maxX, at.x); minY = Math.min(minY, at.y); front = Math.max(front, at.z);
        if (at.y > tip.y) tip = at.clone();
      }
      const { width, top } = skull(beaver, head);
      expect(width > 0.05, `could not measure the head (${width.toFixed(3)} m across)`);
      expect(maxX - minX <= width, `the fish hat is ${(maxX - minX).toFixed(3)} m across, wider than the head (${width.toFixed(3)} m)`);
      expect(minY > top - SINK, `the fish hat's lowest point is ${minY.toFixed(3)} m up the head, under its crown (${top.toFixed(3)} m): sunk into it`);
      expect(front > 0.05, `the fish's front reaches only ${front.toFixed(3)} m ahead of the head's centre: it does not face the way the beaver does`);
      expect(tip.z < 0 && tip.y > top + 0.08, `the fish hat's highest point, its tail fin, stands ${tip.z.toFixed(3)} m ahead and ${(tip.y - top).toFixed(3)} m above the crown, not up behind`);
      if (live) { // the panel closed a while, for the stream to see the fish hat, then open again at the counter
        await closePanel();
        await wait(5);
        await reach("use", () => shop.counter());
        await tap("act");
        await until(() => !!panel()?.open, 2, "pressed Use at the counter again, no shop panel opened");
      }

      // Classic again, for free: the felt hat back, the fish hat off; Fish kept to wear again.
      button(`Wear ${classic.name}`)?.click();
      await until(() => same(beaver.look, classic), 2, "Wear Classic did not bring the default look back");
      expect(shown(felt!) && !shown(hat!) && !shown(hood!) && !shown(raccoon!) && !shown(christmas!), `wearing Classic: ${worn()}`);
      expect(experience() === had - fish.price, `wearing Classic changed the Experience to ${experience()}`);
      expect(!!button(`Wear ${fish.name}`), "Fish is not kept to wear again after taking it off");
      await closePanel();
    }, "Shopping"],
    ["Wear the raccoon hood", async () => {
      const shop = (window as { shop?: ShopDebug }).shop ?? skip("no shop feature");
      const raccoon = OUTFITS.find((o) => o.id === "raccoon") ?? skip("no Raccoon outfit"), classic = OUTFITS.find((o) => o.id === DEFAULT)!;
      if (shop.state.owned.includes(raccoon.id) || shop.state.wearing !== DEFAULT) shop.reset(); // bought in an earlier round: the wardrobe anew
      if (shop.state.experience < raccoon.price) shop.give(raccoon.price - shop.state.experience);
      const had = shop.state.experience;
      const head = beaver.root.getDescendants(false, (n) => n.name === "head")[0] as TransformNode | undefined ?? skip("the beaver has no head bone");
      const part = (name: string) => beaver.root.getChildMeshes(false).find((m) => m.name === name && m.parent === head);
      const hood = part("raccoon hood"), shark = part("hood"), fish = part("fish hat"), felt = part("hat"), christmas = part("christmas hat");
      expect(!!hood && !!shark && !!fish && !!felt && !!christmas, `the beaver's head lacks ${[hood ? "" : "the raccoon hood", shark ? "" : "the Shark's hood", fish ? "" : "the fish hat", felt ? "" : "the felt hat", christmas ? "" : "the Christmas hat"].filter(Boolean).join(", ")}`);
      const shown = (m: AbstractMesh) => m.isEnabled() && m.isVisible;
      const worn = () => `the raccoon hood ${shown(hood!) ? "shown" : "hidden"}, the felt hat ${shown(felt!) ? "shown" : "hidden"}, the Shark's hood ${shown(shark!) ? "shown" : "hidden"}, the fish hat ${shown(fish!) ? "shown" : "hidden"}, the Christmas hat ${shown(christmas!) ? "shown" : "hidden"}`;
      const feltAlone = () => shown(felt!) && !shown(hood!) && !shown(shark!) && !shown(fish!) && !shown(christmas!);
      expect(feltAlone(), `before Raccoon the beaver does not wear its felt hat alone: ${worn()}`);

      await toCounter(shop);
      const buy = button(`Buy ${raccoon.name}`);
      expect(!!buy && !buy.disabled, `no button to buy ${raccoon.name} for ${had} Experience (or it is greyed out)`);
      buy!.click();
      await until(() => experience() === had - raccoon.price, 2, `bought Raccoon: Experience went from ${had} to ${experience()}, not down by ${raccoon.price}`);
      expect(!!button(`Wearing ${raccoon.name}`), "the panel does not say Raccoon is worn");
      expect(same(beaver.look, raccoon) && beaver.look.headwear === "raccoon", "the beaver's look is not Raccoon's: the raccoon hood, the warm grey shirt and the grey hood");
      expect(shown(hood!) && !shown(felt!) && !shown(shark!) && !shown(fish!) && !shown(christmas!), `wearing Raccoon: ${worn()}`);

      // Where the hood sits, in the head's own frame (x across, y up, z ahead), against the skull measured from the coat.
      head.computeWorldMatrix(true);
      const toHead = head.getWorldMatrix().clone().invert(), world = hood!.computeWorldMatrix(true), data = hood!.getPositionData(false, false)!, at = new Vector3();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, front = -Infinity;
      const ear = { left: new Vector3(0, -Infinity, 0), right: new Vector3(0, -Infinity, 0) };
      for (let i = 0; i < data.length; i += 3) {
        Vector3.TransformCoordinatesFromFloatsToRef(data[i]!, data[i + 1]!, data[i + 2]!, world, at);
        Vector3.TransformCoordinatesToRef(at, toHead, at);
        minX = Math.min(minX, at.x); maxX = Math.max(maxX, at.x); minY = Math.min(minY, at.y); front = Math.max(front, at.z);
        const side = at.x < 0 ? "right" : "left";
        if (at.y > ear[side].y) ear[side] = at.clone();
      }
      const { width, top } = skull(beaver, head);
      expect(width > 0.05, `could not measure the head (${width.toFixed(3)} m across)`);
      expect(maxX - minX <= width, `the raccoon hood is ${(maxX - minX).toFixed(3)} m across, wider than the head (${width.toFixed(3)} m)`);
      expect(minY > top - SINK, `the raccoon hood's lowest point is ${minY.toFixed(3)} m up the head, under its crown (${top.toFixed(3)} m): sunk into it`);
      for (const [side, tip] of Object.entries(ear)) {
        expect(tip.y > top + 0.03 && Math.abs(tip.x) > 0.02, `the raccoon hood's highest point on the ${side} stands ${(tip.y - top).toFixed(3)} m above the crown, ${tip.x.toFixed(3)} m across: no ear standing up on that side`);
      }
      expect(front > 0.05, `the raccoon hood's front, its mask band, reaches only ${front.toFixed(3)} m ahead of the head's centre: it does not face the way the beaver does`);
      if (live) { // the panel closed a while, for the stream to see the ears and the mask, then open again at the counter
        await closePanel();
        await wait(5);
        await reach("use", () => shop.counter());
        await tap("act");
        await until(() => !!panel()?.open, 2, "pressed Use at the counter again, no shop panel opened");
      }

      // Classic again, for free: the felt hat back alone; Raccoon kept to wear again.
      button(`Wear ${classic.name}`)?.click();
      await until(() => same(beaver.look, classic), 2, "Wear Classic did not bring the default look back");
      expect(feltAlone(), `wearing Classic: ${worn()}`);
      expect(experience() === had - raccoon.price, `wearing Classic changed the Experience to ${experience()}`);
      expect(!!button(`Wear ${raccoon.name}`), "Raccoon is not kept to wear again after taking it off");
      await closePanel();
    }, "Shopping"],
    ["Wear the Christmas hat", async () => {
      const shop = (window as { shop?: ShopDebug }).shop ?? skip("no shop feature");
      const christmas = OUTFITS.find((o) => o.id === "christmas") ?? skip("no Christmas outfit"), classic = OUTFITS.find((o) => o.id === DEFAULT)!;
      if (shop.state.owned.includes(christmas.id) || shop.state.wearing !== DEFAULT) shop.reset(); // bought in an earlier round: the wardrobe anew
      if (shop.state.experience < christmas.price) shop.give(christmas.price - shop.state.experience);
      const had = shop.state.experience;
      const head = beaver.root.getDescendants(false, (n) => n.name === "head")[0] as TransformNode | undefined ?? skip("the beaver has no head bone");
      const part = (name: string) => beaver.root.getChildMeshes(false).find((m) => m.name === name && m.parent === head);
      const hat = part("christmas hat"), felt = part("hat"), shark = part("hood"), fish = part("fish hat"), raccoon = part("raccoon hood");
      expect(!!hat && !!felt && !!shark && !!fish && !!raccoon, `the beaver's head lacks ${[hat ? "" : "the Christmas hat", felt ? "" : "the felt hat", shark ? "" : "the Shark's hood", fish ? "" : "the fish hat", raccoon ? "" : "the raccoon hood"].filter(Boolean).join(", ")}`);
      const shown = (m: AbstractMesh) => m.isEnabled() && m.isVisible;
      const worn = () => `the Christmas hat ${shown(hat!) ? "shown" : "hidden"}, the felt hat ${shown(felt!) ? "shown" : "hidden"}, the Shark's hood ${shown(shark!) ? "shown" : "hidden"}, the fish hat ${shown(fish!) ? "shown" : "hidden"}, the raccoon hood ${shown(raccoon!) ? "shown" : "hidden"}`;
      const others = () => !shown(shark!) && !shown(fish!) && !shown(raccoon!);
      const feltAlone = () => shown(felt!) && !shown(hat!) && others();
      expect(feltAlone(), `before Christmas the beaver does not wear its felt hat alone: ${worn()}`);

      await toCounter(shop);
      const buy = button(`Buy ${christmas.name}`);
      expect(!!buy && !buy.disabled, `no button to buy ${christmas.name} for ${had} Experience (or it is greyed out)`);
      buy!.click();
      await until(() => experience() === had - christmas.price, 2, `bought Christmas: Experience went from ${had} to ${experience()}, not down by ${christmas.price}`);
      expect(!!button(`Wearing ${christmas.name}`), "the panel does not say Christmas is worn");
      expect(same(beaver.look, christmas) && beaver.look.headwear === "christmas", "the beaver's look is not Christmas's: the Christmas hat, the pine-green shirt and the red cone");
      expect(shown(hat!) && !shown(felt!) && others(), `wearing Christmas: ${worn()}`);

      // Where the hat sits, in the head's own frame (x across, y up, z ahead), against the skull measured from the coat.
      head.computeWorldMatrix(true);
      const toHead = head.getWorldMatrix().clone().invert(), world = hat!.computeWorldMatrix(true), data = hat!.getPositionData(false, false)!, at = new Vector3();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, tip = new Vector3(0, -Infinity, 0);
      for (let i = 0; i < data.length; i += 3) {
        Vector3.TransformCoordinatesFromFloatsToRef(data[i]!, data[i + 1]!, data[i + 2]!, world, at);
        Vector3.TransformCoordinatesToRef(at, toHead, at);
        minX = Math.min(minX, at.x); maxX = Math.max(maxX, at.x); minY = Math.min(minY, at.y);
        if (at.y > tip.y) tip = at.clone();
      }
      const { width, top } = skull(beaver, head);
      expect(width > 0.05, `could not measure the head (${width.toFixed(3)} m across)`);
      expect(maxX - minX <= width, `the Christmas hat is ${(maxX - minX).toFixed(3)} m across, wider than the head (${width.toFixed(3)} m)`);
      expect(minY > top - SINK, `the Christmas hat's lowest point is ${minY.toFixed(3)} m up the head, under its crown (${top.toFixed(3)} m): sunk into it`);
      expect(Math.abs(maxX + minX) / 2 < 0.01, `the Christmas hat's middle is ${((maxX + minX) / 2).toFixed(3)} m to one side: not between the ears`);
      // Its highest point is the pompom, on the tip flopped back behind the hat's foot.
      expect(tip.y > top + 0.06 && tip.z < -0.03, `the Christmas hat's highest point stands ${tip.z.toFixed(3)} m ahead and ${(tip.y - top).toFixed(3)} m above the crown: not the pompom on a tip flopped back`);
      if (live) { // the panel closed a while, for the stream to see the hat, then open again at the counter
        await closePanel();
        await wait(5);
        await reach("use", () => shop.counter());
        await tap("act");
        await until(() => !!panel()?.open, 2, "pressed Use at the counter again, no shop panel opened");
      }

      // Classic again, for free: the felt hat back alone; Christmas kept to wear again.
      button(`Wear ${classic.name}`)?.click();
      await until(() => same(beaver.look, classic), 2, "Wear Classic did not bring the default look back");
      expect(feltAlone(), `wearing Classic: ${worn()}`);
      expect(experience() === had - christmas.price, `wearing Classic changed the Experience to ${experience()}`);
      expect(!!button(`Wear ${christmas.name}`), "Christmas is not kept to wear again after taking it off");
      await closePanel();
    }, "Shopping"],
    ["Pick a class", async () => {
      const shop = (window as { shop?: ShopDebug }).shop ?? skip("no shop feature");
      if (!pond) return skip("no pond");
      if (shop.state.class !== null) shop.reset(); // a run cut short left one: start as every beaver does
      try {
        await toCounter(shop);
        await pickClass(shop, "Swimmer");
        await closePanel();
        await leave(shop);

        // Into the pond from its west shore and straight across, east: timed once it swims at full speed.
        const z = pond.z - clear(), west = pond.x - pond.radius - 1.2, east = pond.x + pond.radius + 2;
        await walkTo(west, z, { near: 0.6, limit: 60 });
        await walkTo(east, z, { arrived: () => player.afloat, limit: 20 });
        expect(player.afloat, "walked into the pond, never afloat");
        want.to = new Vector3(east, 0, z);
        const time = clock();
        let from: Vector3 | undefined, t0 = 0, swum = 0, took = 0;
        try {
          await until(() => time.t > 0.8, 3, "");
          from = player.feet.clone(); t0 = time.t;
          await until(() => time.t - t0 >= 2 || !player.afloat, 4, "");
          swum = Math.hypot(player.feet.x - from.x, player.feet.z - from.z); took = time.t - t0;
        } finally { want.to = undefined; time.on = false; }
        expect(took > 1.5, `swam only ${took.toFixed(2)} s before landing on the far shore`);
        const speed = swum / took, swimmer = beaverClass("swimmer")!.swimSpeed;
        expect(Math.abs(speed - swimmer) < 0.1, `a Swimmer swims at ${speed.toFixed(2)} m/s, not about ${swimmer} (no class: ${SWIM_SPEED})`);
        if (live) await wait(2);

        // Back at the counter, a Gnawer, and a tree no one has bitten gnawed down: each bite in 0.4 s, as many as ever.
        await walkTo(east, z, { arrived: () => !player.afloat, limit: 20 });
        await toCounter(shop);
        await pickClass(shop, "Gnawer");
        await closePanel();
        await leave(shop);
        const b = needBuild(), unbitten = () => standingTrees(b).find((i) => (standing(b.state.trees[i])?.bites ?? 0) === 0);
        const first = unbitten() ?? skip("no unbitten tree left");
        // The bites of each tree: another beaver may fell this one first, and this beaver the next unbitten one. All of
        // them counted; only this beaver's own timed: another beaver in the shared world (a bot, the stream's copy of
        // this page) may bite the same tree, before this one gets there or beside it, at its own pace.
        const bitten = new Map<number, number[]>(), own = new Map<number, number[]>(), gnawed = clock();
        const offAll = game.events.on("gnaw", (e) => { bitten.set(e.tree, [...bitten.get(e.tree) ?? [], gnawed.t]); });
        const offOwn = game.events.on("buildChange", ({ change: c, remote }) => { if (!remote && c.type === "bite") own.set(c.tree, [...own.get(c.tree) ?? [], gnawed.t]); });
        const off = () => { offAll(); offOwn(); };
        let tree: number;
        try { tree = await fell(first, unbitten); } finally { off(); gnawed.on = false; }
        const bites = bitten.get(tree) ?? [];
        const need = bitesToFell(measure(world.trees![tree]!).radius);
        expect(bites.length === need, `tree ${tree} fell after ${bites.length} bites, it takes ${need} as without a class`);
        const mine = own.get(tree) ?? [];
        expect(mine.length >= 2, `tree ${tree} fell after ${need} bites, only ${mine.length} of them this beaver's: no pace to time`);
        const gnawer = beaverClass("gnawer")!.biteTime, each = (mine.at(-1)! - mine[0]!) / (mine.length - 1);
        expect(Math.abs(each - gnawer) < 0.06, `a Gnawer bites every ${each.toFixed(2)} s, not about ${gnawer} (no class: ${BITE_TIME})`);
        // And into wood, as a player would use it: left lying, it lies for good where it fell (from the shop's side, across
        // the foot of a neighbour), and the dam work's beaver cannot get to that one.
        await split(tree);

        // And back to no class: the card shows only the level, the beaver swims and bites as every beaver.
        await toCounter(shop);
        await pickClass(shop, "No class");
        expect(player.swimSpeed === SWIM_SPEED && game.classEffect?.biteTime === BITE_TIME, `with no class it swims at ${player.swimSpeed} m/s and bites in ${game.classEffect?.biteTime} s, not ${SWIM_SPEED} and ${BITE_TIME}`);
        await closePanel();
        if (live) await leave(shop);
      } finally {
        if (shop.state.class !== null) shop.reset();
      }
    }, "Shopping"],
    ["Read the calendar", async () => {
      const shop = (window as { shop?: ShopDebug }).shop ?? skip("no shop feature");
      const board = shop.calendar;
      // The tour as a test plays without the network: it gives the board House of AI events of this week, on the
      // browser's clock. Live, the board keeps the real ones the server gave it, for the stream.
      const now = new Date();
      const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7, 12);
      const at = (day: number, hour: number) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + day, hour, Math.round((hour % 1) * 60)).toISOString();
      const given: HouseEvent[] = [
        { name: "Evening Talk", start: at(1, 18.5), end: at(1, 21) }, // Tuesday, at half past
        { name: "Night Hackathon", start: at(2, 20), end: at(3, 10) }, // Wednesday into Thursday
        { name: "Workshop", start: at(5, 10), end: at(5, 14) }, // Saturday, two that overlap
        { name: "Lunch Meetup", start: at(5, 12), end: at(5, 16) },
        { name: "build fridays hamburg - work on your startup", start: at(4, 16), end: at(4, 23) }, // Luma lists it too
      ];
      if (!live) board.give(given);

      // Along the path to the shop (hopped over in the fast tour), then up to the board, stopping facing it.
      const door = shop.door(3);
      await walkTo(door.x, door.z, { near: 0.6, limit: 90, hop: true });
      const stand = board.front(3.2), closer = board.front(2.6);
      await walkTo(stand.x, stand.z, { near: 0.4, limit: 20 });
      await walkTo(closer.x, closer.z, { near: 0.3, limit: 10 });
      if (live) await wait(5);

      // The board, 3.6 × 2.1 m.
      const face = kit.stage.scene.getMeshByName("shop-calendar-face");
      expect(!!face, "no Calendar board face in the scene");
      const box = face!.getBoundingInfo().boundingBox, wide = box.extendSize.x * 2 * face!.scaling.x, high = box.extendSize.y * 2 * face!.scaling.y;
      expect(Math.abs(wide - 3.6) < 0.01 && Math.abs(high - 2.1) < 0.01, `the Calendar board is ${wide.toFixed(2)} × ${high.toFixed(2)} m, not 3.6 × 2.1 m`);

      // The week of the browser's own today, Monday first, today marked once.
      const week = board.week, days = week.days;
      const keys = Array.from({ length: 7 }, (_, i) => dayKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 12)));
      expect(days.map((d) => d.key).join() === keys.join(), `the board shows ${days.map((d) => d.key).join(", ")}, not the week ${keys[0]} … ${keys[6]}`);
      expect(days[0]!.name === "Mon" && days[6]!.name === "Sun", `the board's week runs ${days[0]!.name} … ${days[6]!.name}, not Mon … Sun`);
      const marked = days.filter((d) => d.today);
      expect(marked.length === 1 && marked[0]!.key === dayKey(now), `today is marked on ${marked.map((d) => d.key).join(", ") || "no day"}, not ${dayKey(now)}`);
      // Build Fridays 16:00 – 23:00 on the Friday, once; each House of AI event on its day at its local time, side by side where they overlap.
      const said = (e: CalendarEntry) => `${e.name} ${span(e)}${e.lanes > 1 ? ` (${e.lane + 1} of ${e.lanes})` : ""}`;
      const fridays = `${BUILD_FRIDAYS.name} ${span(BUILD_FRIDAYS)}`;
      expect(fridays === "Build Fridays 16:00 – 23:00", `Build Fridays is ${fridays}, not 16:00 – 23:00`);
      const read = days.map((d) => d.entries.map(said));
      if (live) {
        // The real events, whatever they are: Build Fridays on the Friday once, and on no other day.
        expect(read.every((d, i) => d.filter((e) => e === fridays).length === (i === 4 ? 1 : 0)), `Build Fridays stands on ${days.map((d, i) => `${d.name} ×${read[i]!.filter((e) => e === fridays).length}`).join(" ")}, not once on Friday`);
      } else {
        expect(board.events.length === given.length, `the board holds ${board.events.length} House of AI events, ${given.length} were given`);
        const expected: string[][] = [[], ["Evening Talk 18:30 – 21:00"], ["Night Hackathon 20:00 – 24:00"], ["Night Hackathon 08:00 – 10:00"],
          [fridays], ["Workshop 10:00 – 14:00 (1 of 2)", "Lunch Meetup 12:00 – 16:00 (2 of 2)"], []];
        expect(read.every((d, i) => d.join("|") === expected[i]!.join("|")), `entries: ${days.map((d, i) => `${d.name} [${read[i]!.join(", ")}]`).join(" ")}; expected ${expected.map((d, i) => `${days[i]!.name} [${d.join(", ")}]`).join(" ")}`);
      }
      // The hours of the day, from morning to midnight, down the board's left.
      const hours = span(week.hours);
      expect(hours === "08:00 – 24:00", `the board shows the hours ${hours}, not 08:00 – 24:00`);
      expect(!!week.title, "the board has no month and year over its week");

      // Straight at it and on, at its middle and near both ends: it stops the beaver in front of its face.
      if (live) return;
      for (const along of [0, -1.5, 1.5]) {
        const before = board.front(2.2, along), behind = board.front(-1.5, along);
        await walkTo(before.x, before.z, { near: 0.3, limit: 15 });
        want.to = new Vector3(behind.x, 0, behind.z);
        try { await wait(4); } finally { want.to = undefined; }
        const p = board.toBoard(player.feet);
        expect(p.z > 0, `the beaver walked through the Calendar board ${along} m from its middle (${p.z.toFixed(2)} m behind its face)`);
        expect(p.z < 0.9 && Math.abs(p.x - along) < 0.6, `the beaver never got up to the Calendar board ${along} m from its middle (at ${p.x.toFixed(2)}, ${p.z.toFixed(2)} m)`);
      }
    }, "Shopping"],
  ];
};
