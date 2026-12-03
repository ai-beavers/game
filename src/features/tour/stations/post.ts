// Up to one good's spot on the trading post, as the trading stations go there (trade.ts, hotbar.ts). Each spot pays
// for its own good, and they lie side by side along the counter (src/features/trade/place.ts), so a beaver that stops
// where E offers "a trade" may stand at the spot beside: the tour once paid a stick at the feather's spot and waited
// for a pinecone (issue 189), when another beaver (the stream's tour plays in the same world) stood in front of the
// pinecone's spot and the walk stepped round it to the right, onto the feather's. It goes on until E would deal at
// this spot, round another beaver from the counter's nearer end.
import { POST_GOODS as GOODS } from "../../trade/ledger.ts";
import { ALONG, FRONT, spotFor, standAt } from "../../trade/place.ts";
import type { Kit } from "../kit.ts";

/** m along the counter from a spot's standing place to the way in round another beaver: past the counter's end. */
const BESIDE = 0.9;

export const toSpot = async ({ player, walkTo, reach }: Kit, spot: number) => {
  const stand = standAt(spot), end = spot < (GOODS.length - 1) / 2 ? -1 : 1;
  const beside = { x: stand.x + ALONG.x * end * BESIDE, z: stand.z + ALONG.z * end * BESIDE };
  // From in front of it, as a beaver coming from the meadow does.
  await walkTo(stand.x + FRONT.x * 1.4, stand.z + FRONT.z * 1.4, { near: 0.4, hop: true, limit: 60 });
  // Straight in; blocked, out to the counter's end and in along its front.
  await reach("trade", (attempt) => attempt === 1 ? beside : stand, false, undefined, () => spotFor(player.feet.x, player.feet.z) === spot);
};
