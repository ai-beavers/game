import { Constants } from "@babylonjs/core/Engines/constants.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { Scene } from "@babylonjs/core/scene.js";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
// The portal storm's rings (GLOSSARY.md): a few large violet rings in fixed places high over the clearing, above the
// treetops and well inside the bank (src/world/terrain.ts RIM), each turned to face the middle of the clearing so it
// reads as a ring from most of it. One mesh, one quad a ring, one self-lit shader: no scene light, no fog, no light
// cast, no collider, the same on every picture quality. How far each is open and how bright follows the sky's portal
// amount (weather.ts), the rings opening one after another as it rises and closing in turn as it falls; each spins
// slowly in its own plane. Nothing flashes: every change of brightness follows the eased amount.
//
//   const rings = makePortals(scene);   rings(time, portal 0 … 1) each frame; hidden at 0

/** Where the rings hang (x, y, z, m), how large they are (m across, open), in which order they open, which way they spin.
 *  The clearing's crowns reach about 15 m: each ring's lower edge, tilted towards the middle, stays above 16 m. */
const RINGS = [
  { at: [-8, 22, -25], size: 14, order: 0, spin: 0.22 },
  { at: [25, 22.5, 3], size: 13, order: 0.35, spin: -0.27 },
  { at: [-25, 21.5, 8], size: 12, order: 0.6, spin: 0.3 },
  { at: [6, 23, 26], size: 14, order: 0.85, spin: -0.2 },
] as const;
/** Each ring faces this point: the middle of the clearing, a little over the ground. */
const FACING = new Vector3(0, 2, 0);

export function makePortals(scene: Scene) {
  const positions: number[] = [], corners: number[] = [], rings: number[] = [], index: number[] = [];
  RINGS.forEach(({ at, size, order, spin }, i) => {
    const centre = new Vector3(...at), normal = FACING.subtract(centre).normalize();
    const u = Vector3.Cross(normal, Vector3.Up()).normalize(), v = Vector3.Cross(u, normal).normalize();
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const p = centre.add(u.scale(x * size / 2 / 0.8)).add(v.scale(y * size / 2 / 0.8)); // the open ring at 0.8 of the quad
      positions.push(p.x, p.y, p.z);
      corners.push(x, y);
      rings.push(order, spin);
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  });
  const mesh = new Mesh("portal-rings", scene);
  mesh.setVerticesData("position", positions, false, 3);
  mesh.setVerticesData("corner", corners, false, 2);
  mesh.setVerticesData("ring", rings, false, 2);
  mesh.setIndices(index);
  mesh.isPickable = false;
  mesh.setEnabled(false);
  const material = new ShaderMaterial("portal-rings", scene, {
    vertexSource: `precision highp float;
      uniform mat4 worldViewProjection; attribute vec3 position; attribute vec2 corner, ring;
      varying vec2 vCorner, vRing;
      void main() { vCorner = corner; vRing = ring; gl_Position = worldViewProjection * vec4(position, 1.); }`,
    fragmentSource: `precision highp float;
      uniform float time, amount;
      varying vec2 vCorner, vRing;
      void main() {
        // This ring's own share of the amount: the first opens first, the last closes first.
        float open = smoothstep(vRing.x * .35, vRing.x * .35 + .65, amount);
        if (open <= .002) discard;
        float r = length(vCorner), R = .8 * open, a = atan(vCorner.y, vCorner.x) + time * vRing.y;
        float band = exp(-pow((r - R) / (.025 + .03 * open), 2.));
        float knots = .65 + .35 * sin(a * 7.); // brighter knots along the rim, that show it turning
        float halo = exp(-max(0., r - R) * 9.) * (1. - smoothstep(.88, 1., r)) * step(R * .9, r);
        float inside = 1. - smoothstep(R * .9, R, r);
        float swirl = pow(.5 + .5 * sin(a * 3. + r / max(R, .05) * 8.), 3.); // arms that wind in towards the middle
        vec3 deep = vec3(.07, .01, .14), arm = vec3(.45, .14, .8), rim = vec3(.85, .55, 1.);
        // Premultiplied: a dark violet well with glowing arms in the ring, a bright rim, a soft halo round it.
        float well = inside * .85;
        vec3 color = (deep + arm * swirl * (.3 + .7 * r / max(R, .05))) * well + arm * halo * .5 + rim * band * knots * 1.1;
        float alpha = clamp(well + band + halo * .4, 0., 1.);
        gl_FragColor = vec4(color, alpha) * open;
      }`,
  }, { attributes: ["position", "corner", "ring"], uniforms: ["worldViewProjection", "time", "amount"], needAlphaBlending: true });
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.alphaMode = Constants.ALPHA_PREMULTIPLIED;
  mesh.material = material;
  return (time: number, amount: number) => {
    mesh.setEnabled(amount > 0.001);
    material.setFloat("time", time).setFloat("amount", amount);
  };
}
