// The Plane (a viewer's wish): a small wooden propeller plane with an open cockpit, the beaver's size, parked on the
// meadow east of the pond. With empty paws beside it, on land, E offers "Fly": the beaver climbs into the cockpit and
// the plane flies by itself (Player.ride in the air, Player.carry each step): a run over the grass, a climb over the
// treetops, once round the clearing, down again and to a stop on the spot it left, where the beaver climbs out beside
// it. Nothing is offered in the air and the move keys do nothing. place.ts says where it stands and where it flies.
//
//   import { create as plane } from "./features/plane/index.ts";   after hoverboard in FEATURES (it shares E)
//
// The plane is the player's own (docs/adr/0003, as the canoe and the Hoverboard): one per browser, never sent, never
// saved: parked in its place after a reload. Others see a beaver sitting and moving through the air (Motion.low
// "sit"), not the plane. Events flightStart and flightEnd.
//
// Debug, for bun shot --eval (window.plane): plane.park (where it stands) · plane.cruise (m its seat holds over the
// parked spot's ground round the loop) · plane.loop (m from the middle to the loop) · plane.duration (s) ·
// plane.flying · plane.at() (stands beside it, empty-pawed).
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Stage } from "../../engine.ts";
import { box, compound, enable, place, PhysicsMotionType, SOLID } from "../../physics.ts";
import type { CreateFeature } from "../../game.ts";
import type { Actor, Offer } from "../../player/index.ts";
import { material, mergeStatic } from "../../world/models.ts";
import { BESIDE, CRUISE, FLIGHT_TIME, LOOP, SIZE, climbOut, flight, near, parkedPlace, type Fix } from "./place.ts";

const FLY: Offer = { action: "use", text: "Fly" };
/** m the feet are set down over the ground climbing out: clear of it. */
const STEP_DOWN = 0.05;
/** m over the ground the beaver's capsule is tried for room beside the plane climbing out: about its middle. */
const ROOM = 0.35;
/** rad/s the propeller turns at full speed (it spins up on the run and down on the roll). */
const SPIN = 40;
/** rad the nose is shown up or down at most: the way climbs and comes down steeper than a plane would point. */
const MOST_PITCH = 0.45;

export const create: CreateFeature = (game) => {
  const { stage, world, player, events } = game;
  const level = () => player.waterLevel ?? -Infinity;
  const park = parkedPlace(world.spawn, world.heightAt, level());
  const ground = world.heightAt(park.x, park.z);
  const plane = buildPlane(stage);

  // Solid while it stands there (the fuselage, the wing and the tail), so the beaver walks round it; out of the way in
  // the air.
  const shape = compound(stage.scene, [
    box(stage.scene, SIZE.width / 2, 0.35, SIZE.length / 2, { x: 0, y: 0.35, z: 0 }),
    box(stage.scene, SIZE.span / 2, 0.06, WING.chord / 2, { x: 0, y: WING.y + SIZE.seat, z: WING.z }),
    box(stage.scene, TAIL.span / 2, 0.05, TAIL.chord / 2, { x: 0, y: TAIL.y + SIZE.seat, z: TAIL.z }),
  ]);
  const body = stage.physics.body(new TransformNode("plane body", stage.scene), PhysicsMotionType.STATIC, shape, SOLID);
  const room = box(stage.scene, 0.25, 0.3, 0.25); // about the beaver, for the room beside it climbing out
  place(body, { x: park.x, y: ground, z: park.z }, Quaternion.FromEulerAngles(0, park.heading, 0));
  const stand = () => {
    plane.root.position.set(park.x, ground + SIZE.seat, park.z);
    plane.root.rotation.set(0, park.heading, 0);
  };
  stand();

  // ---- E: climb in beside it with empty paws; nothing in the air -------------------------------------------------
  let flying: ReturnType<typeof flight> | undefined, clock = 0, wants = false, spin = 0, fix: Fix | undefined;
  const canBoard = (carrying: boolean) => !flying && !carrying && !player.riding && !player.afloat && !player.diving && player.motion.grounded && near(player.feet, park);
  const before = player.actor;
  const actor: Actor = {
    begin(carrying) {
      if (flying) return undefined;
      if (canBoard(carrying)) { wants = true; return undefined; }
      return before?.begin(carrying);
    },
    offer(carrying) { return flying ? undefined : canBoard(carrying) ? FLY : before?.offer?.(carrying); },
    step(dt, held) { return before?.step(dt, held); },
  };
  player.actor = actor;

  const takeOff = () => {
    enable(body, false);
    flying = flight(park, world.heightAt, level());
    clock = 0;
    fix = flying.at(0);
    player.ride({ on: "air" });
    player.carry(fix.x, fix.y, fix.z, fix.heading);
    events.emit("flightStart", { place: new Vector3(park.x, ground + SIZE.seat, park.z) });
  };
  /** Back in its place, solid again, whatever ended the flight. */
  const parkIt = () => {
    flying = undefined;
    fix = undefined;
    stand();
    enable(body, true);
  };
  const land = () => {
    // The side the player looks to: the camera's way (its yaw looks from +z round to -z, see camera.gaze).
    const look = player.camera.yaw + Math.PI;
    const clear = (x: number, z: number) => !stage.physics.overlaps(room, Quaternion.Identity(), { x, y: world.heightAt(x, z) + ROOM, z }, SOLID);
    const out = climbOut(park, look, world.heightAt, level(), clear);
    player.ride(undefined);
    player.teleport(out.x, world.heightAt(out.x, out.z) + STEP_DOWN, out.z, park.heading);
    parkIt();
    events.emit("flightEnd", { place: player.feet.clone() });
  };

  Object.assign(window, {
    plane: {
      /** Where it stands: the seat over x, z, its nose along heading. */
      park,
      /** m its seat (the rider's feet) holds over the parked spot's ground round the loop. */
      cruise: CRUISE,
      /** m from the clearing's middle to the loop. */
      loop: LOOP,
      /** s a flight takes. */
      duration: FLIGHT_TIME,
      get flying() { return !!flying; },
      /** Stands beside the cockpit, on its left, facing along it, with empty paws. */
      at() {
        player.drop();
        const x = park.x + Math.cos(park.heading) * BESIDE, z = park.z - Math.sin(park.heading) * BESIDE;
        player.teleport(x, world.heightAt(x, z), z, park.heading);
        player.camera.yaw = park.heading + Math.PI + 0.5;
        return { at: [+x.toFixed(2), +z.toFixed(2)] };
      },
    },
  });

  return {
    step(dt) {
      if (flying && !player.riding) parkIt(); // off without landing: put somewhere else
      if (flying) {
        clock += dt;
        if (clock >= flying.duration) land();
        else {
          fix = flying.at(clock);
          player.carry(fix.x, fix.y, fix.z, fix.heading);
        }
      }
      const now = wants;
      wants = false;
      if (now && !flying && !player.riding) takeOff();
    },
    update(dt) {
      const moving = stage.paused ? 0 : dt;
      // The propeller: up to speed as it starts, down again once it has landed.
      spin += ((flying ? SPIN : 0) - spin) * Math.min(1, 2 * moving);
      plane.propeller.rotation.z += spin * moving;
      if (!flying || !fix) return;
      // With the beaver, at the picture's place between two steps: the seat at its feet, banked and pitched as it flies;
      // the beaver leans with it.
      const node = player.node;
      plane.root.position.copyFrom(node.position);
      const pitch = Math.max(-MOST_PITCH, Math.min(MOST_PITCH, fix.pitch));
      plane.root.rotation.set(-pitch, node.rotation.y, -fix.bank);
      node.rotation.x = -pitch;
      node.rotation.z = -fix.bank;
    },
  };
};

/** The wing and the tailplane, m: span, chord (nose to tail), how high over the seat and how far ahead of it. */
const WING = { span: SIZE.span, chord: 0.5, y: -0.16, z: 0.5 };
const TAIL = { span: 1.0, chord: 0.32, y: 0.12, z: -0.98 };

/** The plane, made in code: a wooden fuselage with an open cockpit, a low wing, a tail, two wheels and a propeller.
 *  Its origin is at the seat (where the rider's feet go), +z to its nose; the wheels stand SIZE.seat under it. */
function buildPlane(stage: Stage) {
  const { scene } = stage;
  const root = new TransformNode("plane", scene);
  root.rotationQuaternion = null;
  const wood = material(scene, "plane wood", 0xb07a44), light = material(scene, "plane light wood", 0xd2a468);
  const paint = material(scene, "plane paint", 0xb0432f), dark = material(scene, "plane dark wood", 0x5c3a1e);
  const tyre = material(scene, "plane tyre", 0x2a2522);
  const parts: Mesh[] = [];
  const part = (mesh: Mesh, mat = wood) => { mesh.material = mat; mesh.receiveShadows = true; mesh.isPickable = false; parts.push(mesh); return mesh; };
  const block = (name: string, w: number, h: number, d: number, x: number, y: number, z: number, mat = wood) => {
    const mesh = part(MeshBuilder.CreateBox(`plane ${name}`, { width: w, height: h, depth: d }, scene), mat);
    mesh.position.set(x, y, z);
    return mesh;
  };
  const W = SIZE.width, L = SIZE.length;
  // The fuselage: the nose ahead of the cockpit, its floor and sides round the seat, the tail behind, narrowing.
  block("nose", W, 0.5, 0.75, 0, 0.05, 0.75);
  block("floor", W, 0.12, 0.7, 0, -0.08, 0.02);
  for (const side of [-1, 1]) block("side", 0.06, 0.42, 0.7, side * (W / 2 - 0.03), 0.07, 0.02);
  block("back", W, 0.38, 0.12, 0, 0.05, -0.38);
  const tail = part(MeshBuilder.CreateCylinder("plane tail", { height: 0.75, diameterTop: 0.62, diameterBottom: 0.2, tessellation: 4 }, scene));
  tail.rotation.set(Math.PI / 2, 0, Math.PI / 4);
  tail.scaling.set(1, 1, 0.8);
  tail.position.set(0, 0.06, -0.8);
  // A red-painted cowl round the nose and a rim round the cockpit.
  block("cowl", W + 0.02, 0.52, 0.14, 0, 0.05, L / 2 - 0.12, paint);
  block("rim front", W + 0.02, 0.05, 0.06, 0, 0.3, 0.37, dark);
  block("rim back", W + 0.02, 0.05, 0.06, 0, 0.26, -0.35, dark);
  for (const side of [-1, 1]) block("rim side", 0.06, 0.05, 0.72, side * (W / 2 - 0.02), 0.29, 0.01, dark);
  // The wing, under the cockpit's front, its tips painted; the tail's plane and fin.
  block("wing", WING.span, 0.06, WING.chord, 0, WING.y, WING.z, light);
  for (const side of [-1, 1]) block("wing tip", 0.3, 0.065, WING.chord + 0.005, side * (WING.span / 2 - 0.15), WING.y, WING.z, paint);
  block("tailplane", TAIL.span, 0.04, TAIL.chord, 0, TAIL.y, TAIL.z, light);
  block("fin", 0.04, 0.38, 0.32, 0, TAIL.y + 0.2, TAIL.z - 0.02, paint);
  // The wheels on their struts, and a skid under the tail.
  for (const side of [-1, 1]) {
    block("strut", 0.04, 0.24, 0.05, side * 0.3, -0.27, 0.62, dark);
    const wheel = part(MeshBuilder.CreateCylinder("plane wheel", { height: 0.07, diameter: 0.24, tessellation: 16 }, scene), tyre);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 0.34, -SIZE.seat + 0.12, 0.62);
  }
  block("skid", 0.04, 0.2, 0.05, 0, -0.14, -1.05, dark);
  const merged = mergeStatic(parts, root);
  for (const mesh of merged) mesh.parent = root;
  // The propeller: a hub and two blades, turning round the nose's axis.
  const propeller = new TransformNode("plane propeller", scene);
  propeller.parent = root;
  propeller.position.set(0, 0.05, L / 2 + 0.03);
  const hub = MeshBuilder.CreateCylinder("plane hub", { height: 0.12, diameterTop: 0.04, diameterBottom: 0.14, tessellation: 12 }, scene);
  hub.rotation.x = Math.PI / 2;
  const blades = MeshBuilder.CreateBox("plane blades", { width: 0.08, height: 0.86, depth: 0.03 }, scene);
  for (const [mesh, mat] of [[hub, paint], [blades, dark]] as const) { mesh.parent = propeller; mesh.material = mat; mesh.receiveShadows = true; mesh.isPickable = false; }
  return { root, propeller };
}
