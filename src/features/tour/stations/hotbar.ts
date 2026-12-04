// The hotbar: a pinecone bought at the trading post, then 2 brings it out of the backpack into the paw and 1 puts it
// back, each with the reach over the shoulder. With the pinecone in the paw, E at a stick puts it back first and picks
// the stick up; 2 with the stick in hand puts the stick down first. A slot pressed as the paw comes back down is the
// next reach's: the paw first brings down what it took out, then reaches again.
import { POST_GOODS as GOODS, type Ledger } from "../../trade/ledger.ts";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";
import { isEnabled } from "../../../physics.ts";
import { toSpot } from "./post.ts";

/** What the trade feature puts on window for tools (src/features/trade/index.ts); only the part the tour needs. */
interface TradeDebug { state: Ledger; held: string | undefined }

export const hotbar = (kit: Kit): Station[] => {
  const { player, expect, until, tap, after, hudText, needBuild, fetchStick, key } = kit;
  /** Presses a slot's key; resolves once the reach is over, with the good in the paw then and how far the paw went. */
  const select = async (n: number, wanted: string | undefined, why: string) => {
    let most = 0;
    key(`Digit${n}`);
    await until(() => {
      most = Math.max(most, player.motion.reachBack ?? 0);
      return trade().held === wanted && most > 0.9 && !player.motion.reachBack;
    }, 5, () => `${why}: the paw holds ${trade().held ?? "nothing"} (reached ${most.toFixed(2)} of the way to the backpack)`);
  };
  const trade = () => (window as { trade?: TradeDebug }).trade ?? skip("no trade feature");
  const good = "pinecone";
  /** A pinecone bought as a player buys it: a stick carried to its spot, E. */
  const buy = async () => {
    needBuild();
    await fetchStick();
    await toSpot(kit, GOODS.findIndex((g) => g.id === good));
    const traded = after("goodTraded");
    await tap("act");
    await until(traded, 6, "paid a stick at the pinecone's spot, no pinecone went into the backpack");
    await until(() => !player.motion.reachBack, 3, "the paw stayed at the backpack");
    expect(hudText("hotbar-count-2").startsWith("×"), `the hotbar's slot 2 says "${hudText("hotbar-count-2")}", not the pinecones' count`);
  };
  return [
    ["Hold a good", async () => {
      await buy();

      await select(2, good, "pressed 2, no pinecone came out of the backpack");
      await select(1, undefined, "pressed 1, the pinecone stayed in the paw");

      // E at a stick with the pinecone in the paw: the pinecone goes back first, then the stick comes up.
      await select(2, good, "pressed 2 again, no pinecone came out");
      await fetchStick();
      expect(!!player.carrying && trade().held === undefined, `E at a stick: ${player.carrying ? "a stick" : "no stick"} in the hand, ${trade().held ?? "nothing"} in the paw`);
      // 2 with the stick in hand: the stick is put down, then the pinecone comes out.
      const stick = player.carrying!;
      await select(2, good, "pressed 2 with a stick in the hand, no pinecone came out");
      expect(!player.carrying && isEnabled(stick.body), "pressed 2 with a stick in the hand, the stick was not put down");
      await select(1, undefined, "pressed 1, the pinecone stayed in the paw");
    }],
    // A player pressing a slot as the paw comes back down: the reach's end used to hand over whatever was selected by
    // then, so the good pressed for went into the paw at once, the paw never up (issue 199: "pressed 1, … reached
    // 0.00", when the tour pressed in the reach's last frame, where the paw's way rounds to 0 and it looks at rest).
    ["Press a slot as the paw comes down", async () => {
      await buy();
      for (let n = 1; n <= 3; n++) {
        key("Digit2");
        // On its way down with the pinecone, the last quarter (more than one picture of the fast tour): 1 now.
        let up = false;
        await until(() => { const r = player.motion.reachBack ?? 0; up ||= r > 0.9; return up && r > 0 && r < 0.25; }, 5,
          () => `pressed 2 (${n} of 3), the paw never came down with the pinecone: it holds ${trade().held ?? "nothing"}`);
        expect(trade().held === good, `the paw came down holding ${trade().held ?? "nothing"}, not the pinecone`);
        await select(1, undefined, `pressed 1 (${n} of 3) as the paw came down with the pinecone, the pinecone stayed in the paw`);
      }
    }, "Hold a good"],
  ];
};
