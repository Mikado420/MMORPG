import type { Material } from "@babylonjs/core/Materials/material";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture";
import type { Scene } from "@babylonjs/core/scene";
import type { GraphicsLevel } from "../graphics";
import { GROUND_TEX } from "./groundConfig";
import { createGroundTexture } from "./groundTexture";

/** 地面の模様の割合（土・石畳・岩）を頂点に持たせるときの名前 */
export const PATTERN_KIND = "groundPattern";

const f = (n: number) => n.toFixed(3);

/**
 * 地形の材質に、模様（草・土・岩・石畳）を足す部品。頂点の色にかけ算するので、色の移り変わりはそのまま残る。
 * 近くは模様、遠くは色だけ（距離で薄める）。画質が低いときは大きい模様を重ねない
 */
class GroundDetailPlugin extends MaterialPluginBase {
  constructor(
    material: Material,
    private texture: BaseTexture,
    private big: boolean,
  ) {
    super(material, "GroundDetail", 200, undefined, true, true);
  }

  override getClassName(): string {
    return "GroundDetailPlugin";
  }

  override getSamplers(samplers: string[]): void {
    samplers.push("groundDetail");
  }

  override getAttributes(attributes: string[]): void {
    attributes.push(PATTERN_KIND);
  }

  override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.setTexture("groundDetail", this.texture);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    const g = GROUND_TEX;
    if (shaderType === "vertex") {
      return {
        CUSTOM_VERTEX_DEFINITIONS: `attribute vec4 ${PATTERN_KIND};\nvarying vec4 vPattern;`,
        CUSTOM_VERTEX_MAIN_END: `vPattern = ${PATTERN_KIND};`,
      };
    }
    const bigSample = this.big
      ? `vec4 b = texture2D(groundDetail, p * ${f(1 / g.bigTileM)} + vec2(0.31, 0.17));
         float gv = a.r * 0.6 + b.r * 0.4; float dv = a.g * 0.65 + b.g * 0.35; float rv = a.b * 0.6 + b.b * 0.4;`
      : `float gv = a.r; float dv = a.g; float rv = a.b;`;
    const s = g.strength;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `uniform sampler2D groundDetail;\nvarying vec4 vPattern;`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
        {
          vec2 p = vPositionW.xz;
          float fade = 1.0 - smoothstep(${f(g.fadeNear)}, ${f(g.fadeFar)}, length(vEyePosition.xyz - vPositionW));
          vec4 a = texture2D(groundDetail, p * ${f(1 / g.tileM)});
          ${bigSample}
          float wd = clamp(vPattern.x, 0.0, 1.0);
          float wc = clamp(vPattern.y, 0.0, 1.0);
          float wr = clamp(vPattern.z, 0.0, 1.0);
          float wg = max(0.0, 1.0 - wd - wc - wr);
          float norm = wg + wd + wc + wr;
          float k = ((gv - 0.5) * ${f(s.grass)} * wg + (dv - 0.5) * ${f(s.dirt)} * wd
                   + (rv - 0.5) * ${f(s.rock)} * wr + (a.a - 0.5) * ${f(s.cobble)} * wc) / norm;
          baseColor.rgb *= 1.0 + k * 2.0 * fade;
        }`,
    };
  }
}

/** 地形の材質に、模様を足す */
export function attachGroundDetail(material: Material, scene: Scene, level: GraphicsLevel): void {
  const opt = GROUND_TEX.byLevel[level];
  new GroundDetailPlugin(material, createGroundTexture(scene, opt.aniso), opt.big);
}
