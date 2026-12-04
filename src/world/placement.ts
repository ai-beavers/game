// How a Spot from place.ts becomes a model's world matrix: scaled, turned about y and set on the ground, sunk a little
// so its foot does not float on a slope. The world draws and shapes its scenery with it; tests that need the same
// shapes in the same places use it too.
//
//   const m = placement(spot, TREE_SINK);   Vector3.TransformCoordinates(templatePoint, m) is that point in the world
import { Vector3, Quaternion, Matrix } from "@babylonjs/core/Maths/math.vector.js";
import type { Spot } from "./place.ts";
import { heightAt } from "./terrain.ts";

/** How deep a clearing tree's foot sits in the ground, per unit of its scale (m). */
export const TREE_SINK = 0.12;

const UP = new Vector3(0, 1, 0);

/** sink: m per unit of the spot's scale. */
export const placement = (s: Spot, sink: number) => Matrix.Compose(
  Vector3.One().scale(s.scale), Quaternion.RotationAxis(UP, s.turn),
  new Vector3(s.x, heightAt(s.x, s.z) - sink * s.scale, s.z));
