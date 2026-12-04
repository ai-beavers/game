// Tests for how the Organizers board puts its entries in columns. Run: bun test src/features/organizers
import { expect, test } from "bun:test";
import { columns, lines } from "./layout.ts";

const e = (lodge: string, name: string) => ({ lodge, name, link: `example.org/${name}` });
const ofLodges = (cs: ReturnType<typeof columns>) => cs.map((c) => c.map((g) => `${g.lodge}:${g.people.length}`).join(" "));

test("each lodge is a heading over its people, in the list's order", () => {
  const cs = columns([e("Kiel", "a"), e("Kiel", "b"), e("Berlin", "c")], 1);
  expect(cs).toHaveLength(1);
  expect(cs[0]!.map((g) => [g.lodge, g.people.map((p) => p.name)])).toEqual([["Kiel", ["a", "b"]], ["Berlin", ["c"]]]);
  expect(lines(cs[0]!)).toBe(5);
});

test("a lodge is never split over two columns, and the tallest column is as short as it can be", () => {
  // Lines (a heading and one per person): A 2, B 5, C 2, D 2, E 3. B goes with A or C (7), so no split beats 7.
  const list = [e("A", "1"), e("B", "1"), e("B", "2"), e("B", "3"), e("B", "4"), e("C", "1"), e("D", "1"), e("E", "1"), e("E", "2")];
  const cs = columns(list, 3);
  expect(cs).toHaveLength(3);
  expect(Math.max(...cs.map(lines))).toBe(7);
  expect(cs.flat().flatMap((g) => g.people)).toEqual(list);
  expect(ofLodges(columns([e("A", "1"), e("B", "1"), e("C", "1"), e("D", "1")], 2))).toEqual(["A:1 B:1", "C:1 D:1"]);
});

test("two lodges of the same name apart in the list stay two headings", () => {
  const cs = columns([e("Kiel", "a"), e("Berlin", "b"), e("Kiel", "c")], 1);
  expect(cs[0]!.map((g) => g.lodge)).toEqual(["Kiel", "Berlin", "Kiel"]);
});

test("fewer lodges than columns leaves the last columns empty", () => {
  expect(columns([e("Kiel", "a")], 3).map((c) => c.length)).toEqual([1, 0, 0]);
  expect(columns([], 2)).toEqual([[], []]);
});
