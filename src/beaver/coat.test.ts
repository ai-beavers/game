// The coat from a player's name (coat.ts). Run: bun test src/beaver
import { expect, test } from "bun:test";
import { coatOf } from "./coat.ts";

test("a beaver with no name wears today's chestnut, of today's length and thickness", () => {
  for (const name of ["", undefined]) {
    const coat = coatOf(name);
    expect(coat.colour.map((v) => +v.toFixed(3))).toEqual([0.2, 0.074, 0.03]);
    expect(coat.length).toBe(1);
    expect(coat.thickness).toBe(1);
  }
});

test("the same name always gives the same coat", () => {
  expect(coatOf("BigImp")).toEqual(coatOf("BigImp"));
});

test("different names give different coats", () => {
  const names = ["BigImp", "Visitor", "Visitor 2", "otter_fan", "Jo", "Mara"];
  const coats = new Set(names.map((name) => JSON.stringify(coatOf(name))));
  expect(coats.size).toBe(names.length);
});

// Generated names, as players type them: words, numbers the server adds, odd letters.
const NAMES = Array.from({ length: 2000 }, (_, i) => `${["Bea", "otter", "Jo", "Kit", "ZZ", "Mara", "ü"][i % 7]}${i % 3 ? ` ${i}` : i}`);

test("every coat's length and thickness stay within their ranges", () => {
  for (const name of NAMES) {
    const { length, thickness } = coatOf(name);
    expect(length).toBeGreaterThanOrEqual(0.85);
    expect(length).toBeLessThanOrEqual(1.2);
    expect(Math.abs(thickness - 1)).toBeLessThanOrEqual(0.15);
  }
  // and fill them: some sleek, some shaggy
  const lengths = NAMES.map((n) => coatOf(n).length);
  expect(Math.min(...lengths)).toBeLessThan(0.9);
  expect(Math.max(...lengths)).toBeGreaterThan(1.15);
});

// The named beavers' coats as they are drawn (linear RGB): src/features/shop/creatures.ts, old-beaver, mrs-beaver.
const SHOPKEEPER = [0.36, 0.15, 0.065], OLD_BEAVER = [0.15, 0.085, 0.05], MRS_BEAVER = [0.13, 0.085, 0.065];
/** How rich a colour is: 0 grey … 1 pure. */
const richness = (c: number[]) => (Math.max(...c) - Math.min(...c)) / Math.max(...c);
const brightness = (c: number[]) => c[0]! + c[1]! + c[2]!;

test("every coat is a natural beaver brown, apart from the named beavers'", () => {
  for (const name of NAMES) {
    const c = coatOf(name).colour;
    expect(c[0]).toBeGreaterThan(c[1]! * 2); // brown: red over green over blue, never grey or green
    expect(c[1]).toBeGreaterThan(c[2]!);
    expect(brightness(c)).toBeLessThan(brightness(SHOPKEEPER) * 0.6); // darker than the Shopkeeper's
    expect(c[0]).toBeLessThan(SHOPKEEPER[0]! * 0.65); // and less red
    expect(richness(c)).toBeGreaterThan(richness(OLD_BEAVER) + 0.1); // richer than the Old Beaver's faded coat
    expect(richness(c)).toBeGreaterThan(richness(MRS_BEAVER) + 0.25); // nothing like Mrs. Beaver's grey-brown
  }
});

/** Pearson's correlation. */
function correlation(a: number[], b: number[]) {
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length, ma = mean(a), mb = mean(b);
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { ab += (a[i]! - ma) * (b[i]! - mb); aa += (a[i]! - ma) ** 2; bb += (b[i]! - mb) ** 2; }
  return ab / Math.sqrt(aa * bb);
}

test("colour, length and thickness vary apart: a dark beaver isn't always the shaggiest", () => {
  const coats = NAMES.map(coatOf);
  const dark = coats.map((c) => -brightness(c.colour)), red = coats.map((c) => c.colour[0]! / brightness(c.colour));
  const length = coats.map((c) => c.length), thickness = coats.map((c) => c.thickness);
  for (const [a, b] of [[dark, length], [dark, thickness], [length, thickness], [red, length], [red, thickness]] as const)
    expect(Math.abs(correlation(a, b))).toBeLessThan(0.1);
});
