// Where the Organizers board stands: plain numbers, so the bots (net/botworld.ts) steer round its two posts as the
// beaver bumps into them. On the flat meadow east of the path where it comes up from the south to the spawn, a few
// steps from the spawn, its face turned north-west to the path and towards the spawn, so a beaver at the spawn sees it.
// Several metres wide, for the forty-odd people on it, and lifted over every beaver's head on two tall posts: whatever
// walks goes under its face, and only the posts stand in anyone's way. They keep clear of the path, the ways from the
// spawn, the mushrooms and the ways the "Eat mushrooms" station walks to them, Mrs. Beaver's ways home, the Hoverboard,
// the trampoline, the trading post, the workbench and the Lightbulb; the face, high up, keeps clear of whatever is as
// tall as it hangs (place.test.ts).
//
//   BOARD                  its middle on the ground, the way its face looks (yaw, as Player.facing: 0 is +z), its size
//                          and the lower edge of its face over the ground at its middle
//   FRONT · ALONG          unit vectors on the ground: out of its face, and along it
//   READ_AT · READ_PITCH   m out in front of its face where a beaver stands to read it, and the camera's pitch then
//   posts() · footprint()  where its two posts stand, and the circles round them, for steering
/** x, z: m; yaw: radians; width and height of the face, and its lower edge over the ground at its middle, m. */
export const BOARD = { x: 0.25, z: -8.5, yaw: -0.9, width: 5.6, height: 2.1, lift: 1.7 };
export const FRONT = { x: Math.sin(BOARD.yaw), z: Math.cos(BOARD.yaw) };
export const ALONG = { x: FRONT.z, z: -FRONT.x };
/** m from the face to the back of the posts: the board's depth on the ground. */
export const DEPTH = 0.16;
/** m along the face from its middle to each post. */
export const POST_AT = BOARD.width / 2 - 0.35;
/** m: a post's collider, round; and the circle round it the bots steer round. */
export const POST_R = 0.09, STEER_R = 0.2;
/** m out in front of the face where a beaver stands to read it: with the camera behind it at rest, the whole face is in
 *  the picture between the HUD's panels in the top corners, over the beaver's head. */
export const READ_AT = 4.2;
/** rad: the camera's pitch to read it from behind the beaver, a little over it (clear of the bank behind). */
export const READ_PITCH = 0.2;

/** Where the two posts stand on the ground (their middles, a little behind the face). */
export const posts = () => [-1, 1].map((side) => ({
  x: BOARD.x + ALONG.x * side * POST_AT - FRONT.x * DEPTH / 2, z: BOARD.z + ALONG.z * side * POST_AT - FRONT.z * DEPTH / 2,
}));
/** The board's two posts, for whatever steers round it: its face is over every head. */
export const footprint = () => posts().map((p) => ({ ...p, r: STEER_R }));
