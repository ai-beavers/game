// The Organizers board (a viewer's wish): a whiteboard on two posts by the path near the spawn that names the people
// who run AI Beavers, grouped by lodge, their names written large (board.ts, layout.ts, place.ts). The list keeps everyone's link; the
// board does not draw it.
// Who is on it is the list in list.ts, as the Beavership page of the AI Beavers website names them. Everyone's page draws the same board from
// that list; nothing goes over the network or into the saved game, and nothing on it changes during play.
//
//   import { create as organizers } from "./features/organizers/index.ts";
//
// Debug, for bun shot --eval (window.organizers): organizers.entries (what the board drew, lodge and name, empty until drawn)
// · organizers.drawn · organizers.place (where it stands) · organizers.at() stands in front of it, facing it.
import type { CreateFeature } from "../../game.ts";
import { createBoard, type Shown } from "./board.ts";
import { ORGANIZERS } from "./list.ts";
import { BOARD, FRONT, READ_AT, READ_PITCH } from "./place.ts";

export const create: CreateFeature = (game) => {
  const { stage, world, player } = game;
  const board = createBoard(stage, world);
  let entries: readonly Shown[] = [], drawn = false;
  board.show(ORGANIZERS).then((shown) => { entries = shown.map((e) => ({ ...e })); drawn = true; });

  Object.assign(window, {
    organizers: {
      get entries() { return entries; },
      get drawn() { return drawn; },
      place: { x: BOARD.x, z: BOARD.z },
      at() {
        const x = BOARD.x + FRONT.x * READ_AT, z = BOARD.z + FRONT.z * READ_AT, facing = BOARD.yaw + Math.PI;
        player.teleport(x, world.heightAt(x, z), z, facing);
        player.camera.yaw = facing + Math.PI; player.camera.pitch = READ_PITCH;
        return { at: [+x.toFixed(2), +z.toFixed(2)] };
      },
    },
  });

  return { update() { board.light(game.sky?.dark ?? 0); } };
};
