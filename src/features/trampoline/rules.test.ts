import { expect, test } from "bun:test";
import { MAX_RISE, newMat, nextRise, stepMat } from "./rules.ts";

test("a landing on the mat without a push bounces back lower than it fell", () => {
  expect(nextRise(1, false)).toBeCloseTo(0.65);
  expect(nextRise(2, false)).toBeCloseTo(1.3);
});

test("a push as it lands sends it higher than it fell, each bounce higher, up to the most the mat gives", () => {
  expect(nextRise(0.2, true)).toBeCloseTo(0.93); // from a jump onto the mat: 0.6 m up, the mat 0.4 m high
  let rise = 0.2;
  const rises = [];
  for (let i = 0; i < 8; i++) rises.push(rise = nextRise(rise, true));
  for (let i = 1; i < 5; i++) expect(rises[i]!).toBeGreaterThan(rises[i - 1]!);
  expect(rises.at(-1)).toBe(MAX_RISE);
  expect(nextRise(5, true)).toBe(MAX_RISE);
});

test("left alone it bounces lower each time and then stands still on the mat", () => {
  expect(nextRise(0.15, false)).toBe(0);
  let rise = MAX_RISE, bounces = 0;
  while ((rise = nextRise(rise, false)) > 0) bounces++;
  expect(bounces).toBeGreaterThan(3);
  expect(bounces).toBeLessThan(10);
});

/** Steps the mat through a fall from `top` m to the mat at 0 (feet heights), Space held for the last `held` s. */
const fall = (top: number, held: number, onMat = true) => {
  const mat = newMat(), dt = 1 / 120;
  stepMat(mat, dt, { feet: 0, grounded: true, onMat, jump: false });
  const t = Math.sqrt(2 * top / 18);
  for (let s = 0; s < t; s += dt) expect(stepMat(mat, dt, { feet: top - 9 * s * s, grounded: false, onMat, jump: t - s < held })).toBeUndefined();
  return stepMat(mat, dt, { feet: 0, grounded: true, onMat, jump: held > 0 })?.rise;
};

test("the mat bounces a landing on it by the height fallen since the top, pushed while Space was down at the end", () => {
  expect(fall(1, 0)).toBeCloseTo(nextRise(1, false), 1);
  expect(fall(1, 0.1)).toBeCloseTo(nextRise(1, true), 1);
  expect(fall(1, 0.05)).toBeCloseTo(nextRise(1, true), 1);
  expect(fall(1, 0.6)).toBeCloseTo(nextRise(1, true), 1); // held all the way down
});

test("a landing beside the mat or a rest on it bounces nothing", () => {
  expect(fall(1, 0, false)).toBeUndefined();
  const mat = newMat();
  for (let i = 0; i < 100; i++) expect(stepMat(mat, 1 / 120, { feet: 0, grounded: true, onMat: true, jump: false })).toBeUndefined();
  expect(fall(0.1, 0)).toBeUndefined(); // too low to bounce
});
