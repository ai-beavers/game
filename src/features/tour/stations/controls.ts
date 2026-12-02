// Other ways in than the keyboard: a gamepad, and the touch screen's Crawl and View buttons (pressed on their native
// elements, as a finger does; on a desktop the station builds the touch controls itself and takes them away after).
// Stream false: the live stream leaves them out (it plays on a desktop, with no touch controls).
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { WALK_SPEED } from "../../../contracts.ts";
import { touchControls } from "../../controls/touch.ts";
import type { Kit } from "../kit.ts";
import type { Station } from "../live.ts";

const LOWER = 0.04; // m the hips must go down to count as low (as the "Crawl" station)

export const controls = (kit: Kit): Station[] => {
  const { game, player, world, beaver, wait, until, expect, after, walkTo, flat, frame } = kit;
  const hips = () => {
    const bone = beaver.root.getDescendants(false, (n) => n.name === "hips")[0] as TransformNode | undefined;
    expect(!!bone, "the beaver has no hips bone");
    bone!.computeWorldMatrix(true);
    return bone!.getAbsolutePosition().y - player.feet.y;
  };
  const speed = () => Math.hypot(player.velocity.x, player.velocity.z);
  /** The touch screen's native button named name. */
  const button = (name: string) => {
    const found = document.querySelector<HTMLElement>(`#touch-controls [aria-label="${name}"]`);
    expect(!!found && !found.hidden, `no ${name} button among the touch controls`);
    return found!;
  };
  const finger = (target: HTMLElement, type: "pointerdown" | "pointerup") =>
    target.dispatchEvent(new PointerEvent(type, { pointerId: 41, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true }));
  const tap = (target: HTMLElement) => { finger(target, "pointerdown"); finger(target, "pointerup"); target.click(); };
  return [
    // A standard gamepad (a stand-in for navigator.getGamepads): the left stick walks, A jumps.
    ["Gamepad", async () => {
      const pad = { connected: true, index: 0, mapping: "standard", axes: [0, -1, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
      Object.defineProperty(navigator, "getGamepads", { value: () => [pad], configurable: true });
      try {
        const from = player.feet.clone(), steps = after("footstep");
        await wait(1.5);
        const moved = Vector3.Distance(from, player.feet);
        expect(moved > 0.5 && steps(), `the left stick pushed for 1.5 s, the beaver went ${moved.toFixed(2)} m`);
        pad.axes[1] = 0;
        await wait(0.5);
        const jumped = after("jump");
        pad.buttons[0]!.pressed = true;
        await wait(0.3);
        pad.buttons[0]!.pressed = false;
        await until(jumped, 1, "A pressed on the pad, no jump");
      } finally { delete (navigator as { getGamepads?: unknown }).getGamepads; }
      await wait(1);
    }, undefined, false],
    // Crawl held: low on all fours, slower than walking; let go: up again. View tapped: the first-person view, again: back.
    ["Touch", async () => {
      const own = document.getElementById("touch-controls") ? undefined : touchControls(game);
      const unplug = own && player.keys.add(own);
      const crawl = button("Crawl"), viewButton = button("View");
      try {
        if (player.afloat) await walkTo(world.spawn.x, world.spawn.z, { arrived: () => !player.afloat, limit: 40 });
        await wait(0.8);
        expect(!player.afloat && player.motion.grounded, "wanted to start on land, still afloat or in the air");
        const standing = hips();
        const to = flat(world.spawn.x, world.spawn.z) > 1.5 ? world.spawn : { x: world.spawn.x + 1, z: world.spawn.z + 3 };
        let low = Infinity, done = false;
        const speeds: number[] = [];
        const crawling = () => {
          if (player.motion.low === "crawl") { if (speed() > 0.05) speeds.push(speed()); low = Math.min(low, hips()); }
          return done;
        };
        finger(crawl, "pointerdown");
        try {
          await wait(0.6);
          expect(player.motion.low === "crawl", `Crawl held on land, the beaver is ${player.motion.low ?? "standing"}`);
          const time = wait(2).then(() => { done = true; });
          await walkTo(to.x, to.z, { near: 0.3, arrived: crawling, limit: 20 });
          await time;
          // The middle of the speeds it crawled at: a bump by something else is one step, not the crawl.
          const pace = speeds.sort((a, b) => a - b)[speeds.length >> 1] ?? 0;
          expect(low < standing - LOWER, `Crawl held, the hips stay at ${low.toFixed(3)} m, standing ${standing.toFixed(3)} m: not crawling`);
          expect(pace > 0.1 && pace < WALK_SPEED * 0.8, `Crawl held and moving, the beaver went ${pace.toFixed(2)} m/s: not a crawl (walking is ${WALK_SPEED} m/s)`);
        } finally { finger(crawl, "pointerup"); }
        await until(() => hips() > standing - 0.015 && player.motion.low === undefined, 1.5, () => `let go of Crawl, the beaver stays ${player.motion.low ?? "low"}`);

        tap(viewButton);
        await frame(); await frame();
        expect(player.camera.view === "first-person", `View tapped, the camera is in the ${player.camera.view} view`);
        await wait(1);
        tap(viewButton);
        await frame(); await frame();
        expect(player.camera.view === "third-person", `View tapped again, the camera is in the ${player.camera.view} view`);
      } finally {
        if (player.camera.view === "first-person") player.camera.view = "third-person";
        unplug?.(); own?.dispose();
      }
      await wait(1);
    }, undefined, false],
  ];
};
