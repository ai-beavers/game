// Where the Organizers board stands: plain numbers, so the bots (net/botworld.ts) steer round it as the beaver bumps
// into it. On the low hill west of the path, a few steps north of the spawn, its face turned down over the path towards
// the building site, so a beaver walking up the path from the spawn has it on its left and reads it from the path. Clear
// of the path, the ways from the spawn, the Hoverboard, the Campfire and Mrs. Beaver's spots (place.test.ts checks them).
//
//   BOARD                  its middle on the ground, the way its face looks (yaw, as Player.facing: 0 is +z), its size
//   FRONT · ALONG          unit vectors on the ground: out of its face, and along it
//   READ_AT                m out in front of its face where a beaver stands to read it (on the path)
//   footprint()            circles over its length, for steering
/** x, z: m; yaw: radians; width and height of the face, and its lower edge over the ground, m. */
export const BOARD = { x: -4.3, z: -1.4, yaw: 0.72, width: 2.4, height: 1.6, lift: 0.45 };
export const FRONT = { x: Math.sin(BOARD.yaw), z: Math.cos(BOARD.yaw) };
export const ALONG = { x: FRONT.z, z: -FRONT.x };
/** m from the face to the back of the posts: the board's depth on the ground. */
export const DEPTH = 0.16;
/** m out in front of the face where a beaver stands to read it. */
export const READ_AT = 3.4;

/** Circles over the board along its width, for whatever steers round it. */
export const footprint = () => [-1, -0.5, 0, 0.5, 1].map((d) => ({
  x: BOARD.x + ALONG.x * d * (BOARD.width / 2 - 0.1), z: BOARD.z + ALONG.z * d * (BOARD.width / 2 - 0.1), r: 0.2,
}));
