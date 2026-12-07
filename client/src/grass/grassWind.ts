import type { Material } from "@babylonjs/core/Materials/material";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { GRASS } from "./grassConfig";

const f = (n: number) => n.toFixed(3);

/**
 * 草の材質に、風の揺れと「遠くで小さくなって消える」動きを足す部品（頂点シェーダーで動かすので、
 * 草が何千本あっても CPU は何もしない）。center は草を生やす中心（キャラの位置）
 */
export class GrassWindPlugin extends MaterialPluginBase {
  center = { x: 0, z: 0 };

  constructor(
    material: Material,
    private radius: number,
  ) {
    super(material, "GrassWind", 210, undefined, true, true);
    this.registerForExtraEvents = true;
  }

  override getClassName(): string {
    return "GrassWindPlugin";
  }

  override getUniforms() {
    return {
      ubo: [
        { name: "grassTime", size: 1, type: "float" },
        { name: "grassCenter", size: 2, type: "vec2" },
        { name: "grassRadius", size: 1, type: "float" },
      ],
      vertex: "uniform float grassTime;\nuniform vec2 grassCenter;\nuniform float grassRadius;",
    };
  }

  override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateFloat("grassTime", (performance.now() / 1000) * GRASS.windSpeed);
    uniformBuffer.updateFloat2("grassCenter", this.center.x, this.center.z);
    uniformBuffer.updateFloat("grassRadius", this.radius);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "vertex") return null;
    return {
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
        {
          float tip = positionUpdated.y * positionUpdated.y;
          float s = sin(grassTime + worldPos.x * 0.35 + worldPos.z * 0.27) * 0.6
                  + sin(grassTime * 1.7 + worldPos.x * 0.9 + worldPos.z * 0.7) * 0.4;
          worldPos.x += s * ${f(GRASS.windAmp)} * tip;
          worldPos.z += s * ${f(GRASS.windAmp * 0.6)} * tip;
          float d = length(worldPos.xz - grassCenter);
          float keep = 1.0 - smoothstep(grassRadius * 0.7, grassRadius, d);
          float baseY = worldPos.y - positionUpdated.y * finalWorld[1][1];
          worldPos.y = baseY + (worldPos.y - baseY) * keep;
        }`,
    };
  }
}
