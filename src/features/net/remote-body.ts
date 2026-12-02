// Another player's beaver as the physics sees it (src/features/net/remote.ts): a kinematic capsule as big as the
// player's, which the local beaver's character controller walks against but which never pushes it (two kinematic
// bodies do not meet in the solver) nor any loose thing (CREATURE: its collision groups touch nothing; the
// controller's queries ask for every group, so they still see it).
//
//   const capsule = remoteBody(physics, scene);
//   capsule.at(middle)        once a frame: where the beaver is drawn (its middle), however many physics steps follow
//   capsule.body · capsule.dispose()
import { Quaternion } from "@babylonjs/core/Maths/math.vector.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { CREATURE, capsule, place, PhysicsMotionType, type Physics, type PhysicsBody, type XYZ } from "../../physics.ts";
import { HEIGHT, RADIUS } from "../../player/index.ts";

export function remoteBody(physics: Physics, scene: Scene) {
  let body: PhysicsBody | undefined;
  return {
    get body() { return body; },
    at(middle: XYZ) {
      if (!body) {
        const holder = new TransformNode("remote body", scene);
        holder.position.set(middle.x, middle.y, middle.z);
        body = physics.body(holder, PhysicsMotionType.ANIMATED, capsule(scene, HEIGHT / 2 - RADIUS, RADIUS), CREATURE);
      }
      // Put there, standing still: a target (setTargetTransform) is a velocity for one physics step, and a picture
      // holds several (4 in the fast tour, up to 24 on a loaded machine), so it flew on past the beaver by metres and
      // stayed there, an unseen wall where nobody is drawn.
      place(body, middle, Quaternion.Identity());
    },
    dispose() {
      if (!body) return;
      const holder = body.transformNode;
      physics.remove(body);
      holder.dispose();
      body = undefined;
    },
  };
}
