// The Organizers board (a viewer's wish): the whiteboard by the path near the spawn names the people who run AI
// Beavers, grouped by lodge, each with their link beside the name. The beaver walks to the spot in front of the
// board's face, takes the last steps towards it and turns the camera to it from behind, as a player does to read it,
// and checks that the board shows exactly the list (src/features/organizers/list.ts), in order, every name and link.
import { ORGANIZERS, type Organizer } from "../../organizers/list.ts";
import { BOARD, FRONT, READ_AT, READ_PITCH } from "../../organizers/place.ts";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";

/** What the organizers feature puts on window for tools (src/features/organizers/index.ts). */
interface OrganizersDebug { entries: readonly Organizer[]; drawn: boolean }

const show = (list: readonly Organizer[]) => list.length ? list.map((e) => `${e.lodge}: "${e.name}" (${e.link})`).join(", ") : "nobody";

export const organizers = (kit: Kit): Station[] => {
  const { player, live, until, walkTo, wait, expect } = kit;
  return [
    ["Read the organizers board", async () => {
      const board = (window as { organizers?: OrganizersDebug }).organizers ?? skip("no Organizers board");
      // To a few steps in front of its face, the last steps to the reading spot, and the camera turned to it.
      await walkTo(BOARD.x + FRONT.x * (READ_AT + 1.2), BOARD.z + FRONT.z * (READ_AT + 1.2), { near: 0.5, hop: true, limit: 60 });
      await walkTo(BOARD.x + FRONT.x * READ_AT, BOARD.z + FRONT.z * READ_AT, { near: 0.25, limit: 15 });
      // From behind the beaver, a little over it: the whole face in the picture, over its head.
      player.camera.yaw = BOARD.yaw; player.camera.pitch = READ_PITCH;
      const p = player.feet, out = (p.x - BOARD.x) * FRONT.x + (p.z - BOARD.z) * FRONT.z;
      expect(Math.abs(out - READ_AT) < 0.5, `stood ${out.toFixed(1)} m out in front of the board's face, not ${READ_AT} m where it reads it`);
      await until(() => board.drawn, 5, "the board's face was never drawn");
      const same = board.entries.length === ORGANIZERS.length
        && board.entries.every((e, i) => e.lodge === ORGANIZERS[i]!.lodge && e.name === ORGANIZERS[i]!.name && e.link === ORGANIZERS[i]!.link);
      expect(same, `the board shows ${show(board.entries)}, not ${show(ORGANIZERS)}`);
      await wait(live ? 6 : 0.5); // live: a while in front of it, for the stream to read it
    }, "Around the clearing"],
  ];
};
