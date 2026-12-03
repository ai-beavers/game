// The Cyclops's rules as a player meets them: when it rises out of the basin beside the canoe, how it watches, blinks
// and sinks, and when it stays down.
import { expect, test } from "bun:test";
import { heightAt, overBasin } from "../../world/terrain.ts";
import { asleep, stepCyclops, type Cyclops, type CyclopsEvent, type Seen } from "./rules.ts";

/** Over the deep basin, near its middle; and out on the pond north of it, over the shallower bowl. */
const BASIN = { x: 4.1, z: 2.85 }, POND = { x: 5, z: 5.5 };
const noon: Seen = { riding: true, canoe: BASIN, racing: false, hour: 12 };

/** Runs the rules for s seconds in small steps, as the game does; every event on the way. */
function run(c: Cyclops, s: number, seen: Partial<Seen> = {}) {
  const events: CyclopsEvent["name"][] = [];
  for (let t = 0; t < s; t += 0.05) {
    const r = stepCyclops(c, 0.05, { ...noon, ...seen });
    c = r.state; events.push(...r.events.map((e) => e.name));
  }
  return { c, events };
}

test("the points the tests use: one over the basin, one over the pond beside it", () => {
  expect(overBasin(BASIN.x, BASIN.z)).toBe(true);
  expect(overBasin(POND.x, POND.z)).toBe(false);
});

test("it stays asleep while the canoe is out on the pond away from the basin", () => {
  const { c, events } = run(asleep(), 5, { canoe: POND });
  expect(c.phase).toBe("asleep");
  expect(events).toEqual([]);
});

test("it rises when the canoe passes over the basin, no race running, not risen yet today", () => {
  const { c, events } = run(asleep(), 0.2);
  expect(c.phase).toBe("rising");
  expect(c.risenToday).toBe(true);
  expect(events).toEqual(["cyclopsRise"]);
});

test("a beaver swimming or diving over the basin, out of the canoe, does not wake it", () => {
  const { c, events } = run(asleep(), 5, { riding: false });
  expect(c.phase).toBe("asleep");
  expect(events).toEqual([]);
});

test("it stays down while a race runs, even with the canoe right over the basin", () => {
  const { c, events } = run(asleep(), 5, { racing: true });
  expect(c.phase).toBe("asleep");
  expect(events).toEqual([]);
});

test("once up it rises, watches the canoe, blinks once, sinks and is asleep again, within about a dozen seconds", () => {
  const phases: string[] = [], events: string[] = [];
  let c = asleep();
  for (let t = 0; t < 15; t += 0.05) {
    const r = stepCyclops(c, 0.05, noon);
    c = r.state; events.push(...r.events.map((e) => e.name));
    if (phases.at(-1) !== c.phase) phases.push(c.phase);
  }
  expect(phases).toEqual(["rising", "watching", "sinking", "asleep"]);
  expect(events).toEqual(["cyclopsRise", "cyclopsBlink", "cyclopsSink"]);
});

test("it rises only once a day: over the basin again the same day it stays hidden", () => {
  let { c } = run(asleep(), 15);
  ({ c } = run(c, 5, { canoe: POND }));
  const again = run(c, 15);
  expect(again.c.phase).toBe("asleep");
  expect(again.events).toEqual([]);
});

test("after the clearing's next dawn it rises again the first time the canoe crosses the basin", () => {
  let { c } = run(asleep(), 15, { hour: 22 });
  ({ c } = run(c, 1, { canoe: POND, hour: 23.9 }));
  ({ c } = run(c, 1, { canoe: POND, hour: 2 }));
  expect(run(c, 1, { hour: 3 }).c.phase).toBe("asleep"); // still the same day before dawn
  ({ c } = run(c, 1, { canoe: POND, hour: 6 }));
  const next = run(c, 1, { hour: 6.1 });
  expect(next.events).toEqual(["cyclopsRise"]);
});

test("a race starting while it is up sends it down at once", () => {
  for (const up of [1, 5]) { // rising, watching
    let { c } = run(asleep(), up);
    const r = stepCyclops(c, 0.05, { ...noon, racing: true });
    expect(r.state.phase).toBe("sinking");
    expect(r.events.map((e) => e.name)).toEqual(["cyclopsSink"]);
    ({ c } = run(r.state, 5, { racing: true }));
    expect(c.phase).toBe("asleep");
  }
});

test("a race over the basin does not use up the day's rise: on the next crossing after it, it rises", () => {
  let { c } = run(asleep(), 10, { racing: true });
  ({ c } = run(c, 1, { canoe: POND }));
  expect(run(c, 1).events).toEqual(["cyclopsRise"]);
});

test("it rises beside the canoe, in the basin's deep water, never right where the canoe is", () => {
  for (const canoe of [BASIN, { x: 3.4, z: 2.4 }, { x: 4.3, z: 2.2 }, { x: 5.0, z: 3.5 }]) {
    if (!overBasin(canoe.x, canoe.z)) throw new Error(`${canoe.x}, ${canoe.z} is not over the basin`);
    const { c } = run(asleep(), 0.2, { canoe });
    const d = Math.hypot(c.at.x - canoe.x, c.at.z - canoe.z);
    expect(d).toBeGreaterThan(1.5); // clear of the canoe by its waist; its shoulders may tower over it
    expect(d).toBeLessThan(3.5);
    expect(overBasin(c.at.x, c.at.z)).toBe(true);
    expect(heightAt(c.at.x, c.at.z)).toBeLessThan(-1.2); // deeper than the rest of the pond
  }
});
