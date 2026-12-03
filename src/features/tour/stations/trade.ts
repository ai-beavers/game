// Trading: a stick carried to the trading post and paid in for a pinecone, which goes into the backpack. On the way
// the stick is shown at the building site, where E must still build it into the dam: the post never takes the
// dam's prompt. Then the pinecone sold back to the post for a coin from the paw, and bought again with that coin.
// Trading in a crowd: another beaver stands in front of the pinecone's spot, and the stick still buys a pinecone: the
// beaver goes round it to the pinecone's spot, and never pays at the feather's beside it (issue 189).
import { SLOTS } from "../../build/rules.ts";
import { shelf } from "../../trade/hold.ts";
import { POST_GOODS as GOODS, type Ledger } from "../../trade/ledger.ts";
import { FRONT, standAt } from "../../trade/place.ts";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";
import { visit } from "../visitor.ts";
import { toSpot } from "./post.ts";

/** What the trade feature puts on window for tools (src/features/trade/index.ts); only the part the tour needs. */
interface TradeDebug { state: Ledger; held: string | undefined; coins: number }
/** What the net feature puts on window for tools (src/features/net/index.ts); only the part the tour needs. */
interface NetDebug { connected: boolean; drawn(id: number): { x: number; z: number } | undefined }

/** m in front of the pinecone's standing place where the other beaver stands: in the way of a beaver coming in. */
const IN_THE_WAY = 0.3;

export const trading = (kit: Kit): Station[] => {
  const { player, world, live, expect, until, tap, key, after, last, hudText, needBuild, fetchStick, walkTo, loose } = kit;
  const spot = GOODS.findIndex((g) => g.id === "pinecone"), stand = standAt(spot);
  /** Up to the pinecone's spot on the counter, and no other spot. */
  const toPinecone = () => toSpot(kit, spot);
  return [
    ["Trade a stick", async () => {
      const b = needBuild(), trade = (window as { trade?: TradeDebug }).trade ?? skip("no trade feature");
      await fetchStick();
      // At the building site with the stick in hand, E still builds: the dam's prompt is the dam's.
      if (!live) {
        const { origin, across } = b.dam.frame, to = origin.subtract(across.scale(1.25)), n = b.state.dam.length;
        await walkTo(to.x, to.z, { near: 0.4, hop: true });
        const offer = player.offer();
        if (n < SLOTS) expect(offer?.action === "build" && offer.text === "Build into dam", `with a stick at the dam, E would "${offer?.text}", not "Build into dam"`);
        else expect(offer?.action !== "trade", `with a stick at the building site, E would "${offer?.text}"`);
      }
      const good = GOODS[spot]!.id;
      await toPinecone();
      const text = "Trade for pinecone, 0/1"; // a pinecone costs one stick: its pile is always empty
      expect(player.offer()!.text === text, `E offers "${player.offer()!.text}" at the pinecone, not "${text}"`);
      const stick = player.carrying!, owned = trade.state.owned[good] ?? 0, traded = after("goodTraded");
      await tap("act");
      await until(traded, 6, "paid a stick at the pinecone's spot, no pinecone went into the backpack");
      expect(last.goodTraded!.good === good && last.goodTraded!.count === owned + 1, `the backpack got ${last.goodTraded!.good} ×${last.goodTraded!.count}, not ${good} ×${owned + 1}`);
      expect(trade.state.owned[good] === owned + 1, `the backpack holds ${trade.state.owned[good]} pinecones, not ${owned + 1}`);
      expect(!world.sticks.includes(stick) && !loose().includes(stick) && player.carrying !== stick, "the stick paid in is still in the world");
      // The hotbar counts it: slot 2 is the first good owned, and the pinecone is the first on the post.
      const count = `×${owned + 1}`;
      await until(() => hudText("hotbar-count-2") === count, 2, `the hotbar's pinecone slot says "${hudText("hotbar-count-2")}", not "${count}"`);
      await until(() => (player.motion.reachBack ?? 0) === 0, 3, "the paw stayed at the backpack");
    }, "Trading"],
    ["Sell and buy", async () => {
      needBuild();
      const trade = (window as { trade?: TradeDebug }).trade ?? skip("no trade feature");
      const pinecones = () => trade.state.owned.pinecone ?? 0;
      // A pinecone in the backpack: after "Trade a stick" there is one; else one is bought with a stick first.
      if (!pinecones()) {
        await fetchStick();
        await toPinecone();
        const traded = after("goodTraded");
        await tap("act");
        await until(traded, 6, "paid a stick at the pinecone's spot, no pinecone went into the backpack");
      }
      await until(() => !player.motion.reachBack, 4, "the paw stayed at the backpack");

      // 1. Its hotbar slot brings the pinecone into the paw.
      const slot = shelf(trade.state).indexOf("pinecone") + 2;
      key(`Digit${slot}`);
      await until(() => trade.held === "pinecone" && !player.motion.reachBack, 5, `pressed ${slot}, the paw holds ${trade.held ?? "nothing"}, not the pinecone`);

      // 2. Up to the counter; E sells it for one coin.
      await toPinecone();
      const sellText = "Sell pinecone for 1 coin";
      expect(player.offer()?.text === sellText, `with a pinecone in the paw E offers "${player.offer()?.text}" at the post, not "${sellText}"`);
      const coins = trade.coins, owned = pinecones(), sold = after("coinsChanged");
      await tap("act");
      await until(sold, 5, "pressed E with a pinecone in the paw at the post, no coin went into the backpack");
      expect(last.coinsChanged!.coins === coins + 1 && trade.coins === coins + 1, `after the sale the backpack holds ${trade.coins} coins, not ${coins + 1}`);
      expect(pinecones() === owned - 1, `after the sale the backpack holds ${pinecones()} pinecones, not ${owned - 1}`);
      if (owned === 1) expect(trade.held === undefined, `sold the last pinecone, the paw still holds ${trade.held}`);
      await until(() => hudText("coins-count") === String(coins + 1), 2, `the coin counter says "${hudText("coins-count")}", not "${coins + 1}"`);
      await until(() => !player.motion.reachBack, 4, "the paw stayed at the backpack");
      if (trade.held) { // more pinecones: the one in the paw goes back, the paws are empty to buy
        key("Digit1");
        await until(() => trade.held === undefined && !player.motion.reachBack, 5, "pressed 1, the pinecone stayed in the paw");
      }

      // 3. With empty paws at the pinecone's spot, E buys one back with the coin.
      await toPinecone();
      const buyText = "Buy pinecone for 1 coin";
      expect(player.offer()?.text === buyText, `with empty paws and ${trade.coins} coins E offers "${player.offer()?.text}" at the pinecone, not "${buyText}"`);
      const traded = after("goodTraded"), paid = after("coinsChanged");
      await tap("act");
      await until(() => traded() && paid(), 6, "bought a pinecone with a coin, it never went into the backpack");
      expect(last.goodTraded!.good === "pinecone" && last.goodTraded!.count === owned, `the backpack got ${last.goodTraded!.good} ×${last.goodTraded!.count}, not pinecone ×${owned}`);
      expect(trade.coins === coins && last.coinsChanged!.coins === coins, `after buying back the backpack holds ${trade.coins} coins, not ${coins}`);
      expect(pinecones() === owned, `after buying back the backpack holds ${pinecones()} pinecones, not ${owned}`);
      const back = shelf(trade.state).indexOf("pinecone") + 2;
      await until(() => hudText(`hotbar-count-${back}`) === `×${owned}`, 2, `the hotbar's pinecone slot says "${hudText(`hotbar-count-${back}`)}", not "×${owned}"`);
      await until(() => hudText("coins-count") === String(coins), 2, `the coin counter says "${hudText("coins-count")}", not "${coins}"`);
      await until(() => (player.motion.reachBack ?? 0) === 0, 3, "the paw stayed at the backpack");
    }, "Trading"],
    ["Trade past a beaver", async () => {
      needBuild();
      const trade = (window as { trade?: TradeDebug }).trade ?? skip("no trade feature");
      const net = (window as { net?: NetDebug }).net, good = GOODS[spot]!.id;
      if (!net?.connected) return skip("no connection to a server");
      await fetchStick();
      const visitor = await visit("Visitor");
      try {
        const at = { x: stand.x + FRONT.x * IN_THE_WAY, z: stand.z + FRONT.z * IN_THE_WAY };
        visitor.stand({ ...at, y: world.heightAt(at.x, at.z) }, Math.atan2(-FRONT.x, -FRONT.z));
        await until(() => { const d = net.drawn(visitor.id); return !!d && Math.hypot(d.x - at.x, d.z - at.z) < 0.1; }, 5, `the visitor (id ${visitor.id}) never stood in front of the pinecone's spot`);
        await toPinecone();
        const text = "Trade for pinecone, 0/1";
        expect(player.offer()!.text === text, `with another beaver in front of the pinecone, E offers "${player.offer()!.text}", not "${text}"`);
        const owned = trade.state.owned[good] ?? 0, traded = after("goodTraded");
        await tap("act");
        await until(traded, 6, "paid a stick beside another beaver, no pinecone went into the backpack");
        expect(last.goodTraded!.good === good && last.goodTraded!.count === owned + 1, `the backpack got ${last.goodTraded!.good} ×${last.goodTraded!.count}, not ${good} ×${owned + 1}`);
        await until(() => (player.motion.reachBack ?? 0) === 0, 3, "the paw stayed at the backpack");
      } finally { visitor.close(); }
    }, "Trading"],
  ];
};
