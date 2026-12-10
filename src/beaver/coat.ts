// A player's coat from the player's name: every screen has the name, so every screen shows the same player in the
// same coat, and a new name brings a new one. Nothing is sent or saved; the player does not choose it.
//
//   coatOf(name) → { colour, length, thickness, guard }      wear(beaver, coatOf(name))
//
// Pure: no clock, no randomness. Colour, length and thickness come from separate parts of one hash of the name, so a
// dark coat is not always the shaggiest. The named beavers (Mrs. Beaver, the Old Beaver, the Shopkeeper, the River
// kit) keep coats of their own, which no player's comes near.
import type { Beaver, Hair, RGB } from "../contracts.ts";

/** Today's chestnut: a beaver with no name yet wears it, as every beaver did before coats differed. */
export const CHESTNUT: RGB = [0.2, 0.074, 0.03];
/** Guard hairs over a shorter under-fur on every player's beaver: modest, less than the River kit's. */
export const GUARD = 0.3;
export interface Coat extends Hair { colour: RGB }

/** Times today's: the 1.2 cap keeps every headwear outside the fur (each was fitted with room for today's). */
export const LENGTH = [0.85, 1.2] as const;
export const THICKNESS = [0.85, 1.15] as const;
// The colour: from a reddish chestnut to a brown, then from that bright to dark. Every one darker and less red than
// the Shopkeeper's, richer than the Old Beaver's faded coat, and far from Mrs. Beaver's dusky grey-brown.
const RED: RGB = [0.215, 0.072, 0.026], BROWN: RGB = [0.19, 0.084, 0.04];
const BRIGHT = [1.04, 0.5] as const;

/** 32-bit FNV-1a of the name's UTF-16 code units. */
function hash(name: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
/** The part'th of four independent numbers in 0 … 1 from one hash (a murmur3 finaliser on hash and part). */
function part(h: number, k: number) {
  let x = (h ^ Math.imul(k + 1, 0x9e3779b9)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 0x1_0000_0000;
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function coatOf(name: string | undefined): Coat {
  if (!name) return { colour: [...CHESTNUT], length: 1, thickness: 1, guard: GUARD };
  const h = hash(name), brown = part(h, 0), bright = mix(BRIGHT[0], BRIGHT[1], part(h, 1));
  return {
    colour: [0, 1, 2].map((i) => mix(RED[i]!, BROWN[i]!, brown) * bright) as RGB,
    length: mix(LENGTH[0], LENGTH[1], part(h, 2)),
    thickness: mix(THICKNESS[0], THICKNESS[1], part(h, 3)),
    guard: GUARD,
  };
}

/** Dresses a player's beaver in its coat: the colour, and the hair over the body regions. */
export function wear(beaver: Beaver, coat: Coat) {
  beaver.coat = coat.colour;
  beaver.hair = { length: coat.length, thickness: coat.thickness, guard: coat.guard };
}
