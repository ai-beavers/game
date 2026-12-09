// Footsteps (GLOSSARY.md): the animator tells which feet came down in each pose, as the pose puts them on the
// ground. Upright each hind foot in turn; bounding the hind pair as one and the front paws as a second; none in the
// air, afloat, gliding, standing or paused; a long picture neither skips nor doubles one. Positions, not phases.
import { expect, test } from "bun:test";
import { BONES, RUN_SPEED, WALK_SPEED, type Bone, type Footstep, type Motion, type Pose } from "../contracts.ts";
import { createAnimator, gait } from "./index.ts";
import { HAND } from "./ik.ts";
import { add, inv, mul, rotate, type Quat, type Vec } from "./quat.ts";
import { REST } from "./rest.ts";

const moving = (over: Partial<Motion> = {}): Motion => ({ speed: 0, distance: 0, turning: 0, grounded: true, vertical: 0, airTime: 0,
  sinceLanding: 99, landingSpeed: 0, swimming: 0, action: "none", actionProgress: 0, carrying: false, anger: 0, time: 0, ...over });

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** How high the lowest of a hind foot's heel and toe, and a front paw's finger tips, are over the ground. */
function heights(pose: Pose) {
  const world = {} as Record<Bone, { q: Quat; p: Vec }>;
  for (const b of BONES) {
    const r = REST[b], local = pose[b]!, up = r.parent ? world[r.parent] : { q: [0, 0, 0, 1] as Quat, p: [0, 0, 0] as Vec };
    world[b] = { q: mul(up.q, local.rotation), p: add(up.p, rotate(up.q, local.translation ?? r.translation)) };
  }
  const sole = (lr: "L" | "R") => {
    const rest = REST[`foot_${lr}`], a = rest.armaturePosition, f = world[`foot_${lr}`];
    return Math.min(...([[a[0], 0, a[2]], [a[0], 0, a[2] + 0.12]] as Vec[]).map((point) => add(f.p, rotate(f.q, rotate(inv(rest.armatureRotation), sub(point, a))))[1]));
  };
  const paw = (lr: "L" | "R") => add(world[`hand_${lr}`].p, rotate(world[`hand_${lr}`].q, [0, HAND, 0]))[1];
  return { L: sole("L"), R: sole("R"), pawL: paw("L"), pawR: paw("R") };
}

interface Heard extends Footstep { i: number; low: number; before: number }
/** Drives a fresh animator for `seconds` at a steady speed in steps of dt; the Footsteps after the first `settle`
 *  seconds, each with how high its foot is in that pose and how high it was at most over the 0.1 s before. */
function walk(over: Partial<Motion>, seconds = 6, dt = 1 / 240, settle = 2) {
  const a = createAnimator(), m = moving(over), speed = m.speed, heard: Heard[] = [], seen: ReturnType<typeof heights>[] = [];
  for (let i = 0; i * dt < seconds; i++) {
    m.time += dt;
    m.distance += speed * dt;
    const now = heights(a.pose(m, dt));
    seen.push(now);
    if (i * dt < settle) continue;
    for (const f of a.footsteps) {
      const key = f.paws ? (`paw${f.side}` as const) : f.side, back = seen.slice(-Math.round(0.1 / dt));
      heard.push({ ...f, i, low: now[key], before: Math.max(...back.map((h) => h[key])) });
    }
  }
  return { heard, strides: ((seconds - settle) * speed) / gait(speed).cycle };
}

/** Each Footstep lands as its foot is seen to come down: on the ground in that pose, lifted just before. */
function landsWithItsFoot(heard: Heard[]) {
  for (const h of heard) {
    expect(h.low).toBeLessThan(h.paws ? 0.02 : 0.003);
    expect(h.before).toBeGreaterThan(h.low + 0.005);
  }
}

test("bounding at a run: two Footsteps a stride, the hind pair and then the paws, each as its foot comes down", () => {
  const { heard, strides } = walk({ speed: RUN_SPEED });
  expect(Math.abs(heard.length - 2 * strides)).toBeLessThanOrEqual(1);
  // hind, paws, hind, paws: never two of a kind running
  for (let k = 1; k < heard.length; k++) expect(heard[k]!.paws).not.toBe(heard[k - 1]!.paws);
  landsWithItsFoot(heard);
  // ba-dum: the paws come soon after the hind feet, the next push-off longer after them
  const gaps = (paws: boolean) => heard.slice(1).filter((h) => h.paws === paws).map((h) => h.i - heard[heard.indexOf(h) - 1]!.i);
  expect(Math.max(...gaps(true))).toBeLessThan(Math.min(...gaps(false)));
});

test("walking: two Footsteps a stride, left and right in turn, each as a sole plants", () => {
  for (const speed of [0.4, WALK_SPEED]) {
    const { heard, strides } = walk({ speed });
    expect(Math.abs(heard.length - 2 * strides)).toBeLessThanOrEqual(1);
    expect(heard.some((h) => h.paws)).toBe(false);
    for (let k = 1; k < heard.length; k++) expect(heard[k]!.side).not.toBe(heard[k - 1]!.side);
    landsWithItsFoot(heard);
  }
});

test("running upright with a stick: the feet in turn, no paws", () => {
  const { heard, strides } = walk({ speed: RUN_SPEED, carrying: true });
  expect(Math.abs(heard.length - 2 * strides)).toBeLessThanOrEqual(1);
  expect(heard.some((h) => h.paws)).toBe(false);
  for (let k = 1; k < heard.length; k++) expect(heard[k]!.side).not.toBe(heard[k - 1]!.side);
  landsWithItsFoot(heard);
});

test("crawling: each hind foot and each paw, the paws as paws", () => {
  const { heard, strides } = walk({ speed: WALK_SPEED / 2, low: "crawl" });
  const paws = heard.filter((h) => h.paws).length;
  expect(Math.abs(paws - 2 * strides)).toBeLessThanOrEqual(1);
  expect(Math.abs(heard.length - paws - 2 * strides)).toBeLessThanOrEqual(1);
  landsWithItsFoot(heard);
});

test("turning on the spot: the feet step round", () => {
  expect(walk({ turning: 2 }).heard.length).toBeGreaterThan(2);
});

test("none in the air, afloat, gliding or standing still", () => {
  for (const over of [{ speed: RUN_SPEED, grounded: false, airTime: 1 }, { speed: 1, swimming: 1, grounded: false }, { speed: 4, glide: true }, {}] as Partial<Motion>[])
    expect(walk(over).heard).toEqual([]);
});

test("a long picture covering several touchdowns reports each once, as fine ones do", () => {
  for (const speed of [WALK_SPEED, RUN_SPEED]) {
    const count = (step: number) => {
      const a = createAnimator(), m = moving({ speed });
      let n = 0;
      for (let i = 0; i < 250; i++) { m.distance += 0.004; m.time += 0.004 / speed; a.pose(m, 0.004 / speed); } // under way
      // the same ground walked, 4 m, in pictures of `step` metres: 0.4 m is half a second of walking, a fifth running
      for (let d = 0; d < 4 - 1e-9; d += step) {
        m.distance += step; m.time += step / speed; a.pose(m, step / speed); n += a.footsteps.length;
        // each as far into the picture's time as it came down, in turn
        const at = a.footsteps.map((f) => f.at);
        for (let k = 0; k < at.length; k++) { expect(at[k]!).toBeGreaterThanOrEqual(k ? at[k - 1]! : 0); expect(at[k]!).toBeLessThanOrEqual(step / speed); }
      }
      return n;
    };
    const fine = count(0.004), coarse = count(0.4);
    expect(fine).toBeGreaterThan(5);
    expect(Math.abs(coarse - fine)).toBeLessThanOrEqual(1);
  }
});

test("a pose with no time passing reports none, and none bursts out after it", () => {
  const a = createAnimator(), m = moving({ speed: WALK_SPEED }), dt = 1 / 60;
  for (let i = 0; i < 120; i++) { m.distance += WALK_SPEED * dt; a.pose(m, dt); }
  m.distance += 0.3; // more than a stride's worth, and the clock stood still
  a.pose(m, 0);
  expect(a.footsteps).toEqual([]);
  a.pose(m, dt);
  expect(a.footsteps).toEqual([]);
});
