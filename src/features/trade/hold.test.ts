// The hotbar's hold, as a player sees it: a good comes out of the backpack with one reach, goes back with one, and
// a swap is one reach too. Frames of 1/60 s. Run: bun test src/features/trade
import { expect, test } from "bun:test";
import { busy, RISE } from "../lantern/stow.ts";
import { newMotion } from "../../player/state.ts";
import { full, newHold, shelf, SLOTS, stepHold, useUp } from "./hold.ts";
import { newLedger } from "./ledger.ts";

const dt = 1 / 60;
function play(h: ReturnType<typeof newHold>, seconds: number, busy = false) {
  let most = 0;
  for (let t = 0; t < seconds; t += dt) { stepHold(h, dt, busy); most = Math.max(most, h.reach); }
  return most;
}

test("the shelf holds the goods owned, in the trading post's order", () => {
  const l = newLedger();
  expect(shelf(l)).toEqual([]);
  l.owned = { shell: 2, pinecone: 1 };
  expect(shelf(l)).toEqual(["pinecone", "shell"]);
});

test("a good comes into the paw at the backpack, and goes back the same way", () => {
  const h = newHold();
  h.want = "feather";
  play(h, RISE - 0.05);
  expect(h.held).toBeUndefined(); // the paw is not at the backpack yet
  expect(full(h)).toBe(true);
  expect(play(h, 2)).toBeGreaterThan(0.95);
  expect([h.held, h.reach, full(h)]).toEqual(["feather", 0, true]);
  h.want = undefined;
  expect(play(h, 2)).toBeGreaterThan(0.95);
  expect([h.held, full(h)]).toEqual([undefined, false]);
});

test("a swap is one reach; busy waits, and cuts one under way short", () => {
  const h = newHold();
  h.want = "pinecone";
  expect(play(h, 2, true)).toBe(0);
  expect(h.held).toBeUndefined();
  play(h, 2);
  h.want = "shell";
  play(h, 0.2);
  play(h, dt, true);
  expect([h.held, h.reach, h.at]).toEqual(["shell", 0, undefined]);
});

test("the beaver jolted off the ground for one step as the pinecone goes back, by a stick settling under its feet: the paw still goes all the way to the backpack (issue 196)", () => {
  const h = newHold(), standing = { ...newMotion(), grounded: true };
  h.want = "pinecone";
  play(h, 2);
  h.want = undefined; // 1 pressed
  // As the probe in the tour saw it: in the second frame of the reach off the ground for a step (grounded: false, the
  // only busy part it recorded), and on it again. The small rise is assumed, not measured.
  const frames = [standing, { ...standing, grounded: false, airTime: dt, vertical: 0.3 }, ...Array(120).fill(standing)];
  let most = 0;
  for (const m of frames) { stepHold(h, dt, busy(m, false)); most = Math.max(most, h.reach); }
  expect(most).toBeGreaterThan(0.95);
  expect([h.held, h.reach]).toEqual([undefined, 0]);
});

test("six slots: the shelf holds all five goods, the charm after the loaf", () => {
  expect(SLOTS).toBe(6);
  const l = newLedger();
  l.owned = { charm: 1, shell: 1, loaf: 2, feather: 1, pinecone: 1 };
  expect(shelf(l)).toEqual(["pinecone", "feather", "shell", "loaf", "charm"]);
});

test("a good used up at the workbench leaves the paw at once; another good in the paw stays", () => {
  const h = newHold();
  h.want = "feather";
  play(h, 2);
  useUp(h, ["feather", "shell"]);
  expect([h.held, h.want, h.reach, full(h)]).toEqual([undefined, undefined, 0, false]);
  h.want = "pinecone";
  play(h, 2);
  useUp(h, ["feather", "shell"]);
  expect([h.held, h.want]).toEqual(["pinecone", "pinecone"]);
  // On its way out of the backpack when it is used up: the reach is cut, nothing is left in the paw.
  h.want = "shell";
  play(h, 0.2);
  useUp(h, ["feather", "shell"]);
  expect([h.held, h.want, h.at, h.reach]).toEqual([undefined, undefined, undefined, 0]);
});

test("long pictures still show the paw at the backpack in the one where the good changes hands", () => {
  // A slow machine in the fast tour: 0.4 s of the game in each picture, longer than the paw stays up there.
  for (const step of [0.4, 0.34, 0.25]) {
    const h = newHold();
    h.want = "pinecone";
    let swapped: number | undefined;
    for (let t = 0; t < 3 && swapped === undefined; t += step) { stepHold(h, step, false); if (h.held) swapped = h.reach; }
    expect(swapped).toBe(1);
  }
});

test("1 pressed in the last frame of the reach that brought the pinecone out, the paw already drawn at rest: the pinecone still goes back with a whole reach (issue 199)", () => {
  // Frames of 1/120 s (a 120 Hz screen): the reach's last frame comes a hair before its end, where the paw's way to the
  // backpack rounds to 0, and the station (as a player) sees the paw at rest and presses 1 there.
  const h = newHold(), dt = 1 / 120;
  h.want = "pinecone";
  let pressed = false, most = 0;
  for (let t = 0; t < 4; t += dt) {
    stepHold(h, dt, false);
    if (pressed) most = Math.max(most, h.reach);
    else if (h.held === "pinecone" && h.reach === 0) { h.want = undefined; pressed = true; }
    if (pressed && h.held === undefined) break;
  }
  expect(pressed).toBe(true);
  expect(h.held).toBeUndefined();
  expect(most).toBeGreaterThan(0.95); // the paw went up to the backpack before the pinecone left it
});

test("a slot chosen while the paw comes back down: it comes down with what it took out, then reaches again for the new one", () => {
  const h = newHold();
  h.want = "pinecone";
  play(h, RISE + 0.2); // past the backpack: the pinecone in the paw, on its way down
  h.want = "shell";
  for (let t = 0; t < 0.5; t += dt) { stepHold(h, dt, false); if (h.at === undefined) break; }
  expect(h.held).toBe("pinecone");
  expect(play(h, 2)).toBeGreaterThan(0.95);
  expect(h.held).toBe("shell");
});
