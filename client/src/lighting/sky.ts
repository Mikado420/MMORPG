import { Effect } from "@babylonjs/core/Materials/effect";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector2, Vector3, Vector4 } from "@babylonjs/core/Maths/math.vector";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { SCENE } from "../sceneConfig";
import { NIGHT_SKY } from "../daynight/dayConfig";
import { SKY } from "./lightConfig";

const VERTEX = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

const FRAGMENT = `
precision highp float;
varying vec3 vDir;
uniform vec3 topColor;
uniform vec3 horizonColor;
uniform vec3 sunColor;
uniform vec3 sunDir;
uniform vec3 cloudLit;
uniform vec3 cloudShade;
uniform vec4 cloudParams; // x: 細かさ, y: 出る量の境目, z: 濃さ, w: 使わない
uniform vec2 scrollA;
uniform vec2 scrollB;
uniform vec2 halo; // x: 広い光, y: 芯
uniform sampler2D cloudTex;
uniform float night; // 0: 昼 〜 1: 夜
uniform vec3 glowColor;
uniform vec3 glowDir;
float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
void main() {
  vec3 d = normalize(vDir);
  float up = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(horizonColor, topColor, pow(up, ${SKY.gradientPower.toFixed(2)}));
  float s = max(dot(d, sunDir), 0.0);
  if (d.y > 0.01) {
    vec2 uv = d.xz / (d.y + 0.3) * cloudParams.x;
    float a = texture2D(cloudTex, uv + scrollA).r;
    float b = texture2D(cloudTex, uv * 1.7 + scrollB).r;
    float n = a * 0.65 + b * 0.35;
    float c = smoothstep(cloudParams.y, cloudParams.y + 0.28, n) * smoothstep(0.02, 0.14, d.y);
    // 太陽の側の面は明るく、反対側は少し暗く
    float lit = clamp(0.62 + (n - texture2D(cloudTex, uv + scrollA + sunDir.xz * 0.02).r) * 5.0, 0.0, 1.0);
    vec3 cc = mix(cloudShade, cloudLit, lit) + sunColor * pow(s, 6.0) * 0.25;
    cc *= 1.0 - night * ${NIGHT_SKY.cloudDim.toFixed(2)};
    col = mix(col, cc, c * cloudParams.z);
  }
  if (night > 0.01 && d.y > 0.02) {
    // 星：空の向きを格子に区切り、まれに光らせる
    vec3 cell = floor(d * ${NIGHT_SKY.starScale.toFixed(1)});
    float h = hash(cell);
    float star = step(1.0 - ${NIGHT_SKY.starDensity.toFixed(4)}, h) * (0.5 + 0.5 * hash(cell + 3.0));
    col += vec3(star) * night * night * ${NIGHT_SKY.starBrightness.toFixed(2)} * smoothstep(0.02, 0.25, d.y);
  }
  // 聖域の光：夜、北西の空がうっすら緑に光る
  float g = pow(max(dot(d, glowDir), 0.0), ${NIGHT_SKY.glowSharpness.toFixed(1)});
  col += glowColor * g * night * night * ${NIGHT_SKY.glowStrength.toFixed(2)} * smoothstep(-0.05, 0.3, d.y + 0.15);
  col += sunColor * (pow(s, 6.0) * halo.x + pow(s, 400.0) * halo.y);
  gl_FragColor = vec4(col, 1.0);
}`;

/** つなぎ目のない、やわらかい雲の模様の画像（値のノイズを重ねる） */
function cloudTexture(scene: Scene): RawTexture {
  const n = SKY.cloudTexSize;
  const data = new Uint8Array(n * n);
  let seed = 7919;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const octaves: Float32Array[] = [];
  for (let o = 0; o < SKY.cloudOctaves; o++) {
    const g = 4 << o; // 格子の細かさ
    const lat = new Float32Array(g * g);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    octaves.push(lat);
  }
  const fade = (t: number): number => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let v = 0;
      let amp = 0.5;
      let total = 0;
      octaves.forEach((lat, o) => {
        const g = 4 << o;
        const fx = (x / n) * g;
        const fy = (y / n) * g;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const tx = fade(fx - x0);
        const ty = fade(fy - y0);
        const at = (i: number, j: number): number => lat[(j % g) * g + (i % g)]!;
        const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
        const bottom = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
        v += (top * (1 - ty) + bottom * ty) * amp;
        total += amp;
        amp *= 0.5;
      });
      data[y * n + x] = Math.round((v / total) * 255);
    }
  }
  const tex = RawTexture.CreateLuminanceTexture(data, n, n, scene, true, false, Texture.BILINEAR_SAMPLINGMODE);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  return tex;
}

/**
 * 空：上は濃い青、地平線は霧の色のグラデーションに、ゆっくり流れる雲と、太陽のにじみ。
 * 空の球はカメラについてきて、ほかの物より先に描く（深さには書かない）
 */
export class Sky {
  readonly mesh: Mesh;
  private mat: ShaderMaterial;
  private time = 0;
  private scrollA = new Vector2();
  private scrollB = new Vector2();

  constructor(scene: Scene, sunLightDirection: Vector3) {
    Effect.ShadersStore["skyVertexShader"] = VERTEX;
    Effect.ShadersStore["skyFragmentShader"] = FRAGMENT;
    const mat = new ShaderMaterial(
      "skyMat",
      scene,
      { vertex: "sky", fragment: "sky" },
      {
        attributes: ["position"],
        uniforms: ["worldViewProjection", "topColor", "horizonColor", "sunColor", "sunDir", "cloudLit", "cloudShade", "cloudParams", "scrollA", "scrollB", "halo", "night", "glowColor", "glowDir"],
        samplers: ["cloudTex"],
      },
    );
    mat.backFaceCulling = false;
    mat.disableDepthWrite = true;
    mat.fogEnabled = false;
    mat.setTexture("cloudTex", cloudTexture(scene));
    mat.setVector3("sunDir", sunLightDirection.scale(-1).normalize());
    mat.setColor3("cloudLit", Color3.FromHexString(SKY.cloudLit));
    mat.setColor3("cloudShade", Color3.FromHexString(SKY.cloudShade));
    mat.setVector4("cloudParams", new Vector4(SKY.cloudScale, SKY.cloudCut, SKY.cloudAlpha, 0));
    mat.setVector2("halo", new Vector2(SKY.sunHalo, SKY.sunCore));
    mat.setFloat("night", 0);
    mat.setColor3("glowColor", Color3.FromHexString(NIGHT_SKY.glowColor));
    mat.setVector3("glowDir", new Vector3(...NIGHT_SKY.glowDir).normalize());
    mat.setColor3("topColor", Color3.FromHexString(SKY.top));
    mat.setColor3("horizonColor", Color3.FromHexString(SCENE.fogColor));
    mat.setColor3("sunColor", Color3.FromHexString(SCENE.sunColor));
    this.mat = mat;
    // 空は背景（グループ0）。ほかのメッシュは scene.onNewMeshAddedObservable でグループ1に移す
    this.mesh = CreateSphere("sky", { diameter: SKY.size, segments: 16 }, scene);
    this.mesh.material = mat;
    this.mesh.infiniteDistance = true;
    this.mesh.isPickable = false;
    this.mesh.renderingGroupId = 0;
    this.mesh.alwaysSelectAsActiveMesh = true;
    for (const m of scene.meshes) if (m !== this.mesh) m.renderingGroupId = 1;
    scene.onNewMeshAddedObservable.add((m) => {
      if (m !== this.mesh && m.renderingGroupId === 0) m.renderingGroupId = 1;
    });
  }

  /** 毎フレーム呼ぶ。top・horizon・sun は今の区間の色 */
  update(dt: number, top: Color3, horizon: Color3, sun: Color3, night = 0): void {
    this.mat.setFloat("night", night);
    this.time += dt;
    this.scrollA.set(this.time * SKY.cloudSpeed[0]!, this.time * SKY.cloudSpeed[1]!);
    this.scrollB.set(this.time * SKY.cloudSpeed[0]! * 1.6, -this.time * SKY.cloudSpeed[1]! * 1.3);
    this.mat.setVector2("scrollA", this.scrollA);
    this.mat.setVector2("scrollB", this.scrollB);
    this.mat.setColor3("topColor", top);
    this.mat.setColor3("horizonColor", horizon);
    this.mat.setColor3("sunColor", sun);
  }
}
