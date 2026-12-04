// Where the Organizers board stands: plain numbers, so the bots (net/botworld.ts) steer round it as the beaver bumps
// into it. On the flat meadow east of the path, a few steps south-east of the spawn, its face turned south-west to the
// path where it starts, and towards the spawn, so a beaver at the spawn sees it across the path. Several metres wide,
// for the forty-odd people on it, and lifted over a beaver's head, so a beaver standing in front of it hides none of
// them from the camera behind it. Between Mrs. Beaver's ways home from her hiding places in the south and the south-east,
// and clear of the path, the ways from the spawn, the Hoverboard, the trampoline, the trading post, the workbench and the
// Lightbulb (place.test.ts checks them).
//
//   BOARD                  its middle on the ground, the way its face looks (yaw, as Player.facing: 0 is +z), its size
//   FRONT · ALONG          unit vectors on the ground: out of its face, and along it
//   READ_AT · READ_PITCH   m out in front of its face where a beaver stands to read it, and the camera's pitch then
//   footprint()            circles over its length, for steering
/** x, z: m; yaw: radians; width and height of the face, and its lower edge over the ground, m. */
export const BOARD = { x: 2.5, z: -5.0, yaw: -2.26, width: 5.6, height: 2.1, lift: 0.9 };
export const FRONT = { x: Math.sin(BOARD.yaw), z: Math.cos(BOARD.yaw) };
export const ALONG = { x: FRONT.z, z: -FRONT.x };
/** m from the face to the back of the posts: the board's depth on the ground. */
export const DEPTH = 0.16;
/** m out in front of the face where a beaver stands to read it: with the camera behind it at rest, the whole face is in
 *  the picture between the HUD's panels in the top corners, over the beaver's head. */
export const READ_AT = 3.4;
/** rad: the camera's pitch to read it from behind the beaver, a little over it (clear of the bank behind). */
export const READ_PITCH = 0.15;

/** Circles over the board along its width, for whatever steers round it. */
export const footprint = () => [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((d) => ({
  x: BOARD.x + ALONG.x * d * (BOARD.width / 2 - 0.1), z: BOARD.z + ALONG.z * d * (BOARD.width / 2 - 0.1), r: 0.2,
}));
