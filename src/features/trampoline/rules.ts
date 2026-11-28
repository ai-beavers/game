// The Trampoline's bounce, plain numbers so it can be tested alone: how high the mat sends the beaver back up after
// a landing on it, from how far it fell and whether Space pushed into the mat as it landed.
//
//   const rise = nextRise(fallen, pushed);    m over the mat; 0: it stays on the mat, standing
//   const mat = newMat();  stepMat(mat, dt, { feet, grounded, onMat, jump })   once per step: a Bounce on a landing
//   TRAMPOLINE, onMat(feet, ground)          where it stands, and whether the feet are on its mat

/** Of the height fallen, how much the mat gives back by itself. */
export const KEEP = 0.65;
/** m a push (Space held or pressed just before landing) adds to the rise. */
export const PUSH = 0.8;
/** m over the mat a bounce rises at most. */
export const MAX_RISE = 2;
/** m: a rise lower than this is no bounce: it comes to rest on the mat. */
export const STILL = 0.12;

/** m over the mat the beaver rises after landing on it from `fallen` m up. */
export function nextRise(fallen: number, pushed: boolean): number {
  const rise = Math.min(MAX_RISE, Math.max(0, fallen) * KEEP + (pushed ? PUSH : 0));
  return rise < STILL ? 0 : rise;
}

/** s before the landing within which Space still counts as a push. */
export const PUSH_WINDOW = 0.25;

/** What the mat remembers between steps: the top of the beaver's flight, how long since Space was down, and whether
 *  it stood last step. */
export interface Mat { top: number; sinceJump: number; grounded: boolean }
/** A bounce: m over the mat it rises to, m it fell onto the mat, whether Space pushed. */
export interface Bounce { rise: number; fallen: number; pushed: boolean }
export const newMat = (): Mat => ({ top: -Infinity, sinceJump: Infinity, grounded: true });

/** Once per physics step, after the player moved: its feet's height, whether it stands, whether its feet are over
 *  the mat, whether Space is down. The bounce when it has just landed on the mat and the mat sends it up now;
 *  undefined otherwise. */
export function stepMat(s: Mat, dt: number, now: { feet: number; grounded: boolean; onMat: boolean; jump: boolean }): Bounce | undefined {
  s.sinceJump = now.jump ? 0 : s.sinceJump + dt;
  const landed = now.grounded && !s.grounded;
  s.top = s.grounded && !now.grounded ? now.feet : Math.max(s.top, now.feet);
  s.grounded = now.grounded;
  if (!landed || !now.onMat) return undefined;
  const fallen = s.top - now.feet, pushed = s.sinceJump <= PUSH_WINDOW, rise = nextRise(fallen, pushed);
  return rise > 0 ? { rise, fallen, pushed } : undefined;
}

/** Where the Trampoline stands, in the flat meadow east of the spawn, south of the pond, clear of every tree, rock and
 *  path (m), and its size: the frame's radius, the mat's height over the ground. Higher than the beaver steps up
 *  (0.15 m) and lower than it jumps (0.6 m): it gets on with a jump. */
export const TRAMPOLINE = { x: 8, z: -3, radius: 1, top: 0.4 };

/** Whether feet at x, y, z stand on the mat (the ground under its middle at `ground`): within its frame, or a little
 *  past it, where the capsule's round bottom still rests on the pad. */
export const onMat = (feet: { x: number; y: number; z: number }, ground: number) =>
  Math.hypot(feet.x - TRAMPOLINE.x, feet.z - TRAMPOLINE.z) < TRAMPOLINE.radius + 0.2 && feet.y > ground + TRAMPOLINE.top - 0.08;
