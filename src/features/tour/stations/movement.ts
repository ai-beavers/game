// Walking, running, jumping and the Double jump round the clearing, over a log in the way, and a run out to its far meadow.
import { gait } from "../../../anim/gait.ts";
import { STEP } from "../../../engine.ts";
import { placeAll } from "../../../world/place.ts";
import { JUMP_HEIGHT, WALL_SOLID } from "../../../player/index.ts";
import { skip, type Kit } from "../kit.ts";
import type { Station } from "../live.ts";

const EASE = 0.5; // s it takes to drop fully onto all fours

export const movement = (kit: Kit): Station[] => {
  const { game, player, world, walkTo, expect, after, since, tap, wait, until, press, everyStep } = kit;
  return [
    ["Walk", async () => {
      const steps = after("footstep");
      await walkTo(world.spawn.x + 1, world.spawn.z + 3);
      expect(steps(), "walked without a footstep");
    }, "Around the clearing"],
    // Bounding at full speed its Footsteps come two to a bound, as its feet land: the hind pair, then the softer paws.
    ["Run", async () => {
      await kit.rest();
      let top = 0, bounds = 0, held = 0, last = player.motion.distance, hind = 0, paws = 0;
      const bounding = (speed: number) => gait(speed).run >= 1; // bounding at full stride
      const full = () => bounding(player.motion.speed) && player.motion.grounded && held > EASE;
      const watch = everyStep(() => {
        const { speed, distance, grounded } = player.motion;
        held = bounding(speed) && grounded ? held + STEP : 0;
        if (full()) bounds += (distance - last) / gait(speed).cycle;
        last = distance;
      });
      const off = game.events.on("footstep", ({ paws: p }) => { if (full()) { if (p) paws++; else hind++; } });
      const fast = () => { top = Math.max(top, player.motion.speed); return false; };
      try { await walkTo(world.spawn.x + 4, world.spawn.z + 1, { run: 1, arrived: fast }); } finally { watch(); off(); }
      expect(top > 1.5, `top speed ${top.toFixed(2)} m/s, not running`);
      const steps = hind + paws, per = `${steps} footsteps (${paws} of the paws) in ${bounds.toFixed(1)} bounds`;
      expect(bounds > 2, `bounded only ${bounds.toFixed(1)} times at full speed`);
      expect(steps > 1.5 * bounds - 1 && steps < 2.5 * bounds + 1, `${per}: not two to a bound`);
      expect(Math.abs(hind - paws) <= Math.max(1, 0.25 * steps), `${per}: not the hind feet and the paws in turn`);
    }, "Around the clearing"],
    ["Jump", async () => {
      const jumped = after("jump"), landed = after("land");
      for (let i = 0; i < 3; i++) { await tap("jump", 0.3); await wait(0.7); }
      expect(jumped() && landed(), "no jump, or no landing");
    }, "Around the clearing"],
    // A jump, and at its top Space again: the Double jump takes the feet higher than one jump, but never as high as
    // the shop's walls keep it out. Space is held, let go and pressed again per physics step, as the game reads a
    // player's keys: a frame of the fast tour holds up to 0.4 s of steps, and pressed by frames the second press came
    // well after the top, on the way down.
    ["Double jump", async () => {
      await wait(0.5); // settled on the ground
      const ground = player.feet.y, jumps = since("jump"), landed = after("land");
      let top = 0, phase: "rise" | "let go" | "again" | "done" = "rise", pressedLanded = false;
      const stop = kit.everyStep(() => {
        const { vertical, grounded } = player.motion;
        top = Math.max(top, player.feet.y - ground);
        if (phase === "rise" && !grounded && vertical <= 0.3) phase = "let go"; // held to the top: the full jump
        else if (phase === "let go") { phase = "again"; pressedLanded = grounded || landed(); } // one step let go: the next press is a fresh one
        else if (phase === "again" && vertical <= 0) phase = "done"; // held to the Double jump's top
        kit.want.jump = phase === "rise" || phase === "again";
      });
      try {
        await until(() => phase !== "rise", 2, "jumped, never came near the top");
        await until(() => phase !== "let go", 1, "never pressed Space again");
        expect(!pressedLanded, "landed before the second press");
        await until(() => player.motion.grounded && phase === "done", 3, () => `still in the air 3 s after the Double jump, the feet ${(player.feet.y - ground).toFixed(2)} m up`);
      } finally { stop(); kit.want.jump = false; }
      expect(jumps() === 2, `${jumps()} jump events, not 2 (a jump and a Double jump)`);
      expect(landed(), "no landing after the two jumps");
      expect(top > JUMP_HEIGHT + 0.05, `the feet went up only ${top.toFixed(2)} m, not over one jump's ${JUMP_HEIGHT} m`);
      expect(top < WALL_SOLID, `the feet went up ${top.toFixed(2)} m, over the shop's walls' ${WALL_SOLID} m`);
    }, "Around the clearing"],
    // The camera follows the beaver, the mouse looks round: a look holds while the beaver stands, and walking on (W
    // and D, half away from the camera) the camera swings round behind it again.
    ["Camera follows", async () => {
      if (player.camera.view === "first-person") skip("the first-person view looks where the player looks");
      await walkTo(world.spawn.x + 1, world.spawn.z + 3);
      player.camera.turn(0.8, 0);
      const looked = player.camera.yaw;
      await wait(1.5);
      expect(player.camera.yaw === looked, "looked round with the beaver standing, the camera did not hold that look");
      press("KeyW", "keydown"); press("KeyD", "keydown");
      try { await wait(2.5); } finally { press("KeyW", "keyup"); press("KeyD", "keyup"); }
      const swung = Math.abs(Math.atan2(Math.sin(player.camera.yaw - looked), Math.cos(player.camera.yaw - looked)));
      expect(swung > 0.4, `walked half away from the camera for 2.5 s, it swung only ${swung.toFixed(2)} rad round behind`);
    }, undefined, false],
    ["Jump over a log", async () => {
      // The meadow log nearest the spawn (about 0.3 m high, under a jump's 0.6 m), crossed square to its length: its
      // template lies along z, turned about y. Up to it from the spawn's side, then straight over to as far past it.
      // shortcut: the world does not tell where its meadow logs lie; same layout as createWorld uses. Upgrade when World
      // in contracts.ts names them.
      const log = placeAll().log.reduce((a, b) => Math.hypot(a.x - world.spawn.x, a.z - world.spawn.z) < Math.hypot(b.x - world.spawn.x, b.z - world.spawn.z) ? a : b);
      let ax = Math.cos(log.turn), az = -Math.sin(log.turn);
      if (ax * (world.spawn.x - log.x) + az * (world.spawn.z - log.z) > 0) { ax = -ax; az = -az; } // from the spawn's side
      const OFF = 1.3; // m from the log's middle line, both sides
      await walkTo(log.x - ax * OFF, log.z - az * OFF, { near: 0.2, hop: true });
      const jumped = after("jump"), landed = after("land");
      let wide = 0; // how far off the straight line over the log it got: going round the log goes wide
      const off = () => { wide = Math.max(wide, Math.abs(-az * (player.feet.x - log.x) + ax * (player.feet.z - log.z))); return false; };
      await walkTo(log.x + ax * OFF, log.z + az * OFF, { near: 0.3, arrived: off, limit: 12 });
      const past = ax * (player.feet.x - log.x) + az * (player.feet.z - log.z);
      expect(jumped() && landed(), "walked into the log and never jumped, or never landed");
      expect(past > 0.8, `only ${past.toFixed(2)} m past the log's middle`);
      expect(wide < 0.6, `went ${wide.toFixed(2)} m off the line over the log: round it, not over`);
    }, "Around the clearing"],
    ["Walk to the bank", async () => {
      // Due south, away from where the sun sets: 28 m out, where the first clearing's bank stood 4 m high.
      const x = 0, z = -28;
      await walkTo(x, z, { run: 1, near: 1, limit: 60 });
      const out = Math.hypot(player.feet.x, player.feet.z), high = world.heightAt(player.feet.x, player.feet.z);
      expect(out > 26.5, `only ${out.toFixed(1)} m from the middle`);
      expect(high < 1, `the ground ${out.toFixed(1)} m out is ${high.toFixed(2)} m high, not low meadow`);
    }, "Around the clearing"],
  ];
};
