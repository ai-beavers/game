// Astride the Motorbike (Motion.bike): sat down, the feet still on the pegs, the paws forward on the handlebars,
// whatever the speed. Positions, not angles.
import { expect, test } from "bun:test";
import { BONES, type Bone, type Motion, type Pose } from "../contracts.ts";
import { BIKE, createAnimator } from "./index.ts";
import { add, mul, rotate, type Quat, type Vec } from "./quat.ts";
import { REST } from "./rest.ts";

const moving = (over: Partial<Motion> = {}): Motion => ({ speed: 0, distance: 0, turning: 0, grounded: true, vertical: 0, airTime: 0,
  sinceLanding: 99, landingSpeed: 0, swimming: 0, action: "none", actionProgress: 0, carrying: false, anger: 0, time: 1, ...over });

/** Each bone's head in armature space (y up from the feet, the beaver faces +z). */
function placed(pose: Pose) {
  const out = {} as Record<Bone, { q: Quat; p: Vec }>;
  for (const b of BONES) {
    const r = REST[b], local = pose[b]!, up = r.parent ? out[r.parent] : { q: [0, 0, 0, 1] as Quat, p: [0, 0, 0] as Vec };
    out[b] = { q: mul(up.q, local.rotation), p: add(up.p, rotate(up.q, local.translation ?? r.translation)) };
  }
  return out;
}

/** Two seconds on the Motorbike at 5 m/s, turning a little: how far the feet move after it settled, and the end pose. */
function ride() {
  const a = createAnimator(), dt = 1 / 60;
  let at = placed(a.pose(moving(), dt)), swing = 0;
  const first = { L: [0, 0, 0] as Vec, R: [0, 0, 0] as Vec };
  for (let i = 0; i < 120; i++) {
    at = placed(a.pose(moving({ speed: 5, turning: 0.3, time: 1 + i * dt, bike: true }), dt));
    if (i === 60) { first.L = at.foot_L.p; first.R = at.foot_R.p; }
    if (i > 60) for (const lr of ["L", "R"] as const) swing = Math.max(swing, Math.hypot(...at[`foot_${lr}`].p.map((v, k) => v - first[lr][k]!)));
  }
  return { swing, at };
}

test("on the Motorbike at 5 m/s it sits low, its feet still on the pegs, its paws forward on the handlebars", () => {
  const standing = placed(createAnimator().pose(moving(), 1 / 60)), { swing, at } = ride();
  expect(swing).toBeLessThan(0.01); // m: no stride
  expect(at.hips.p[1]).toBeLessThan(standing.hips.p[1] - 0.05); // sat down on the seat
  for (const [lr, sign] of [["L", 1], ["R", -1]] as const) {
    expect(Math.abs(at[`foot_${lr}`].p[0] - sign * BIKE.peg[0])).toBeLessThan(0.03); // out on its peg, either side
    const hand = at[`hand_${lr}`].p;
    expect(hand[2]).toBeGreaterThan(standing[`hand_${lr}`].p[2] + 0.12); // reaching forward
    expect(Math.hypot(hand[0] - sign * BIKE.grip[0], hand[1] - BIKE.grip[1], hand[2] - BIKE.grip[2])).toBeLessThan(0.12); // near its grip
  }
});
