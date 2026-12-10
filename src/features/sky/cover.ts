// The snow's white cover on the clearing's ground: the ground's own colour (its vertex colours and grain) blended
// towards a snowy white by the weather's cover, above the pond only. Its wetness darkening (diffuseColor) still
// applies after it. The meadow's blades take the same amount through coverOf (src/world/grass.ts).
//
//   const cover = coverGround(groundMaterial);   once; one recompile when the plugin joins, none after
//   cover.set(weather.cover, waterLevel);        each frame
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase.js";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer.js";

class SnowCover extends MaterialPluginBase {
  amount = 0;
  level = 0;
  constructor(material: StandardMaterial) { super(material, "Snow cover", 150, {}, true, true); }
  override getClassName() { return "SnowCover"; }
  override getUniforms() {
    return { ubo: [{ name: "snowCover", size: 2, type: "vec2" }], fragment: "uniform vec2 snowCover;" };
  }
  override bindForSubMesh(buffer: UniformBuffer) { buffer.updateFloat2("snowCover", this.amount, this.level); }
  override getCustomCode(shader: string): Record<string, string> | null {
    if (shader !== "fragment") return null;
    return {
      // After the vertex colours, before the light; the fine grain (the ambient texture) still shows on the white.
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
        baseColor.rgb = mix(baseColor.rgb, vec3(.84, .87, .91), snowCover.x * smoothstep(snowCover.y + .05, snowCover.y + .35, vPositionW.y));`,
    };
  }
}

export function coverGround(material: StandardMaterial) {
  const plugin = new SnowCover(material);
  return { set(amount: number, level: number) { plugin.amount = amount; plugin.level = level; } };
}
