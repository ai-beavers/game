// Where the Plane is parked and where it flies: plain numbers from the spawn and the ground's height, so they can be
// tested alone.
//
//   parkedPlace(spawn, heightAt, level)     where it stands after a reload: on open meadow near the spawn
//   flight(park, heightAt, level)           the flight from there: flight.at(t) for t s since take-off, flight.duration
//   near(feet, park)                        whether the feet are near enough to climb in
//   climbOut(park, toward, heightAt, level, clear?)   where the feet go once it has landed: beside the cockpit
//
// The flight, seen from above: once round the clearing's middle. It runs along the circle through the parked spot on the
// grass, lifts off and climbs, going out to the loop (LOOP m from the middle) on the way, flies round at CRUISE m over
// the meadow, comes back in and down onto the grass behind the parked spot and rolls to a stop on it, facing the way it
// was parked. The parked spot lies on open meadow with nothing tall ahead of it along that way, nor behind it.

export interface Place { x: number; z: number }
export type HeightAt = (x: number, z: number) => number;
/** Where the Plane stands: the cockpit's seat over x, z, its nose along heading (radians, as Player.facing: atan2(x, z)). */
export interface Park extends Place { heading: number }
/** Where the Plane is at a moment of the flight: the seat (the rider's feet), m; heading (as Park); bank, rad, positive
 *  rolling its left wing down, into a turn to its left (a heading rising); pitch, rad, positive nose up; airborne 0 on
 *  the grass … 1 at cruise height. */
export interface Fix { x: number; y: number; z: number; heading: number; bank: number; pitch: number; airborne: number }

/** The Plane, m: nose to tail, wing tip to wing tip, how high the seat (the rider's feet) is over the ground parked.
 *  The cockpit is behind the wing, so the beaver climbs out beside the fuselage. */
export const SIZE = { length: 2.3, span: 3.0, seat: 0.38, width: 0.66 };
/** m the tallest tree placed in the clearing reaches over its foot: the tallest tree model of assets/props.glb
 *  (11.86 m) at the largest scale the layout gives a tree (1.25, src/world/place.ts). Measured in the game. */
export const TALLEST_TREE = 11.86 * 1.25;
/** m the cruise holds over the parked spot's ground: over the tallest tree with room to spare, whatever the meadow
 *  under it (up to 1.1 m high in the clearing, src/world/place.ts). */
export const CRUISE = 20;
/** m from the clearing's middle to the loop; its wing tips stay well inside the bank (src/world/terrain.ts RIM, 33). */
export const LOOP = 20;
/** s the flight takes, from the first roll to the stop. */
export const FLIGHT_TIME = 20;

/** Where it stands from the spawn, m along x and z, and its heading: on the open meadow east of the pond, its nose to
 *  the west, so it runs and climbs over the grass, the pond and the low middle of the clearing, the one way long enough
 *  with nothing tall on it. Found by a search of the clearing as it is (place.test.ts checks that the flight from there
 *  clears every tree, rock and building). */
const PARK_FROM_SPAWN = { x: 19.5, z: 9 }, PARK_HEADING = -1.75;
/** Which way round the middle it flies: 1 the way a heading rises (turning to its left), -1 the other way. */
const ROUND = 1;
/** m of grass it runs before it lifts off, and rolls on after it touches down. */
const RUN = 7, ROLL = 7;
/** m along the way the climb and the descent take, from the grass to cruise height and back. */
const CLIMB = 30;
/** m of the straight way out ahead of the parked spot, before the curve onto the loop and after the one off it. */
const STRAIGHT = 26;
/** rad it turns from its heading onto the loop, and from the loop onto the way home. */
const ON = 2.5, OFF = 2.2;
/** The curves' handles, as parts of the way from end to end. */
const HANDLE = 0.45;
/** s it takes at the end to turn round on its wheels on the parked spot, back to face the way it was parked. */
const PIVOT = 1.6;
/** rad: the most it banks into a turn; gravity, m/s², banks it as a real one would for its speed and turn. */
const MOST_BANK = 0.5, G = 9.81;
/** m either way along the path the bank averages the turn over, so it rolls in and out instead of jumping. */
const BANK_EASE = 12;
/** m of the climb's and the descent's start the bank is let in over: a wing tip clear of the grass. */
const WINGS_FREE = 8;
/** Points along the way its length is tabled at. */
const TABLE = 900;

const forward = (heading: number) => ({ x: Math.sin(heading), z: Math.cos(heading) });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Where the Plane stands after a reload: open, flat meadow near the spawn, its nose along PARK_HEADING. Its whole
 *  length and span on dry ground; where that is wet (a pond that rose), a little further back along its heading. */
export function parkedPlace(spawn: Place, heightAt: HeightAt, level: number): Park {
  const f = forward(PARK_HEADING), r = { x: f.z, z: -f.x };
  const dry = (x: number, z: number) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
    .every(([a, b]) => heightAt(x + f.x * a! * SIZE.length / 2 + r.x * b! * SIZE.span / 2, z + f.z * a! * SIZE.length / 2 + r.z * b! * SIZE.span / 2) > level + 0.05);
  for (let k = 0; k < 3; k += 0.25) {
    const x = spawn.x + PARK_FROM_SPAWN.x - f.x * k, z = spawn.z + PARK_FROM_SPAWN.z - f.z * k;
    if (dry(x, z)) return { x, z, heading: PARK_HEADING };
  }
  return { x: spawn.x + PARK_FROM_SPAWN.x, z: spawn.z + PARK_FROM_SPAWN.z, heading: PARK_HEADING };
}

type Point = { x: number; z: number };
/** A cubic curve from a to b, leaving a along `da` and arriving at b along `db` (unit), its handles `h` m long. */
const curve = (a: Point, da: Point, b: Point, db: Point, h: number) => (u: number): Point => {
  const v = 1 - u, p1 = { x: a.x + da.x * h, z: a.z + da.z * h }, p2 = { x: b.x - db.x * h, z: b.z - db.z * h };
  const k0 = v * v * v, k1 = 3 * v * v * u, k2 = 3 * v * u * u, k3 = u * u * u;
  return { x: k0 * a.x + k1 * p1.x + k2 * p2.x + k3 * b.x, z: k0 * a.z + k1 * p1.z + k2 * p2.z + k3 * b.z };
};

/** The flight from `park`: where the Plane is t s after take-off (Fix), clamped to the flight. Seen from above: straight
 *  ahead along its heading (on the grass, then lifting off), a curve onto the loop round the clearing's middle (0, 0)
 *  LOOP m out, once round it, a curve off it back onto the line it took off along, and along that line the other way,
 *  onto the grass and to a stop on the parked spot, where it turns round on its wheels to face the way it was parked.
 *  Its height: a climb to CRUISE m over the parked spot's ground, the loop at that height, a descent. `tune` is for
 *  tools searching the clearing. */
export function flight(park: Park, heightAt: HeightAt, level: number, tune: { round?: number; climb?: number; straight?: number; on?: number; off?: number } = {}) {
  const round = tune.round ?? ROUND, climb = tune.climb ?? CLIMB, straight = tune.straight ?? STRAIGHT, on = tune.on ?? ON, off = tune.off ?? OFF;
  const f = forward(park.heading), b = { x: -f.x, z: -f.z };
  const out = { x: park.x + f.x * straight, z: park.z + f.z * straight };
  // The loop's way at angle a round the middle (as a heading), and where it is there.
  const onLoop = (a: number) => ({ x: Math.sin(a) * LOOP, z: Math.cos(a) * LOOP });
  const along = (a: number) => forward(a + round * Math.PI / 2);
  // It joins the loop where the loop's way is its heading turned `on` rad, and leaves it where the loop's way is the
  // way home turned back `off` rad. In between, once round: a good part of 2π.
  const a1 = park.heading + round * on - round * Math.PI / 2, a2 = park.heading + Math.PI - round * off - round * Math.PI / 2;
  let span = (((a2 - a1) * round) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  if (span < Math.PI / 2) span += 2 * Math.PI;
  const j1 = onLoop(a1), j2 = onLoop(a1 + round * span);
  const reach1 = Math.hypot(j1.x - out.x, j1.z - out.z), reach2 = Math.hypot(j2.x - out.x, j2.z - out.z);
  const pieces: ((u: number) => Point)[] = [
    (u) => ({ x: park.x + f.x * straight * u, z: park.z + f.z * straight * u }),
    curve(out, f, j1, along(a1), reach1 * HANDLE),
    (u) => onLoop(a1 + round * span * u),
    curve(j2, along(a1 + round * span), out, b, reach2 * HANDLE),
    (u) => ({ x: out.x + b.x * straight * u, z: out.z + b.z * straight * u }),
  ];
  // The way's length tabled against where along the pieces it is, to fly it at an even speed.
  const per = TABLE / pieces.length;
  const point = (i: number) => { const k = Math.min(pieces.length - 1, Math.floor(i / per)); return pieces[k]!(i / per - k); };
  const lengths = [0];
  let last = point(0);
  for (let i = 1; i <= TABLE; i++) {
    const p = point(i);
    lengths.push(lengths[i - 1]! + Math.hypot(p.x - last.x, p.z - last.z));
    last = p;
  }
  const length = lengths[TABLE]!;
  const where = (s: number) => {
    s = clamp(s, 0, length);
    let lo = 0, hi = TABLE;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (lengths[mid]! <= s) lo = mid; else hi = mid; }
    const gap = lengths[hi]! - lengths[lo]!;
    return point(lo + (gap > 0 ? (s - lengths[lo]!) / gap : 0));
  };
  // The heading along the way: from a little before to a little after (at the ends, the parked heading).
  const headingAt = (s: number) => {
    if (s <= 0.4) return park.heading;
    if (s >= length - 0.4) return park.heading + Math.PI;
    const a = where(s - 0.4), b = where(s + 0.4); // over a few of the table's points, so it turns smoothly
    return Math.atan2(b.x - a.x, b.z - a.z);
  };
  // How sharp the way turns at s, 1/m, positive to the left (a heading rising).
  const curveAt = (s: number) => wrap(headingAt(s + 2) - headingAt(s - 2)) / 4;

  // Along the way: s m flown at t s. It gathers speed evenly over RUN, flies at `speed`, slows evenly over ROLL to a
  // stop on the parked spot, and turns round there on its wheels in the last PIVOT s.
  const stop = FLIGHT_TIME - PIVOT, speed = (length + RUN + ROLL) / stop, runTime = 2 * RUN / speed, rollTime = 2 * ROLL / speed;
  const flown = (t: number) => {
    t = clamp(t, 0, stop);
    if (t < runTime) return 0.5 * speed / runTime * t * t;
    if (t <= stop - rollTime) return RUN + speed * (t - runTime);
    const left = stop - t;
    return length - 0.5 * speed / rollTime * left * left;
  };
  // How far up it is, 0 on the grass … 1 at cruise height, along the way.
  const touchdown = length - ROLL;
  const up = (s: number) => Math.min(smooth((s - RUN) / climb), smooth((touchdown - s) / climb));
  const cruise = heightAt(park.x, park.z) + SIZE.seat + CRUISE;
  const height = (s: number) => {
    const p = where(s), ground = Math.max(heightAt(p.x, p.z), level) + SIZE.seat;
    return ground + Math.max(0, cruise - ground) * up(s);
  };
  const bankAt = (s: number, v: number) => {
    let curve = 0;
    for (let k = -4; k <= 4; k++) curve += curveAt(s + k * BANK_EASE / 4) / 9;
    const free = Math.min(smooth((s - RUN) / WINGS_FREE), smooth((touchdown - s) / WINGS_FREE));
    return clamp(Math.atan(v * v * curve / G), -MOST_BANK, MOST_BANK) * free;
  };

  return {
    /** rad round the loop between the curves on and off it: a good part of once round. */
    span,
    /** s from the first roll to the stop. */
    duration: FLIGHT_TIME,
    /** m of the way, seen from above. */
    length,
    /** m/s it flies at, between the run and the roll. */
    speed,
    /** m (world y) the seat holds round the loop: CRUISE over the parked spot's ground. */
    cruise,
    /** Where it is t s after take-off. */
    at(t: number): Fix {
      const s = flown(t), p = where(s), y = height(s);
      const v = t < runTime ? speed * Math.max(0, t) / runTime : t > stop - rollTime ? speed * Math.max(0, stop - t) / rollTime : speed;
      const rise = height(s + 0.5) - height(s - 0.5); // over 1 m
      // Round on the spot at the end, the way it turned in the air, to face as parked.
      const heading = t > stop ? park.heading + Math.PI + round * Math.PI * smooth((t - stop) / PIVOT) : headingAt(s);
      return { x: p.x, y, z: p.z, heading: wrap(heading), bank: bankAt(s, v), pitch: Math.atan(rise), airborne: up(s) };
    },
  };
}

/** m from the Plane's middle line within which the beaver can climb in, beside the cockpit. */
const NEAR = 1.3;
/** Whether feet at `feet` are beside the Plane parked at `park`: within NEAR of its middle line, nose to tail. */
export function near(feet: Place, park: Park) {
  const f = forward(park.heading), dx = feet.x - park.x, dz = feet.z - park.z;
  const along = clamp(dx * f.x + dz * f.z, -SIZE.length / 2, SIZE.length / 2);
  return Math.hypot(dx - f.x * along, dz - f.z * along) < NEAR;
}

/** m from the middle line to where the feet go climbing out: half the fuselage, half the beaver, a gap. */
const OUT = SIZE.width / 2 + 0.45;
/** Where the feet go climbing out once it has landed at `park`: beside the cockpit, on the side `toward` (radians, as
 *  facing: the way the player looks) points to when that is dry and `clear`, else the other side, a little further out
 *  where neither is right beside it. */
export function climbOut(park: Park, toward: number, heightAt: HeightAt, level: number, clear: (x: number, z: number) => boolean = () => true): Place {
  const f = forward(park.heading), t = forward(toward), left = { x: f.z, z: -f.x }, right = { x: -f.z, z: f.x }; // +x is a beaver's left facing +z
  const sides = left.x * t.x + left.z * t.z >= 0 ? [left, right] : [right, left];
  const dry = (x: number, z: number) => heightAt(x, z) > level + 0.05;
  for (const need of [clear, () => true]) for (let k = OUT; k < OUT + 1.5; k += 0.1) for (const d of sides) {
    const x = park.x + d.x * k, z = park.z + d.z * k;
    if (dry(x, z) && need(x, z)) return { x, z };
  }
  return { x: park.x - f.x * (SIZE.length / 2 + 0.5), z: park.z - f.z * (SIZE.length / 2 + 0.5) }; // behind its tail
}
