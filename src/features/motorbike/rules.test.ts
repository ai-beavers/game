// When the beaver can get on its Motorbike: on dry ground, paws empty, on no other ride.
import { expect, test } from "bun:test";
import { canGetOn, type Facts } from "./rules.ts";

const ready: Facts = { riding: false, carrying: false, holding: false, busy: false, grounded: true, afloat: false, diving: false };

test("on dry ground with empty paws the beaver can get on", () => {
  expect(canGetOn(ready)).toBe(true);
});

test("a stick or a good in the paws, busy with them, swimming, diving, in the air or on another ride: it cannot", () => {
  for (const not of [{ carrying: true }, { holding: true }, { busy: true }, { afloat: true }, { diving: true }, { grounded: false }, { riding: true }])
    expect(canGetOn({ ...ready, ...not })).toBe(false);
});
