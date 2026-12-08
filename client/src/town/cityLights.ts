import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import type { Scene } from "@babylonjs/core/scene";
import { BUILDINGS, CAPITAL_DECOR, CAPITAL_X, CAPITAL_Z, HOUSES, PLAZA_X, PLAZA_Z } from "@mmorpg/shared";
import { seededRandom } from "../decor/thin";
import { NightGlow } from "../daynight/nightGlow";
import type { GraphicsLevel } from "../graphics";
import type { Terrain } from "../terrain/terrain";
import { CITY_LIGHTS as L, DECOR_LOOK, DECOR_TIER } from "./decorLook";
import { at, houseGround } from "./houseMeshes";
import { HOUSE_LOOK } from "./capitalConfig";

/** 建物の中の点（正面が +z）を、世界の位置にする（建物の向き yaw） */
function local(cx: number, cz: number, yaw: number, lx: number, lz: number): [number, number] {
  return [cx + lx * Math.cos(yaw) + lz * Math.sin(yaw), cz - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
}

/** 煙突の煙を出す建物の、煙突の中の位置（建物の中、正面が +z）と、煙突の先の高さ（建物の足元から）。値は town/buildingMesh.ts の煙突に合わせる */
const CHIMNEYS: Record<string, (b: { w: number; d: number; h: number }) => { lx: number; lz: number; top: number }> = {
  smithy: (b) => ({ lx: b.w / 2 - 2, lz: -b.d / 4, top: 10 }),
  kitchen: (b) => ({ lx: -b.w / 2 + 2, lz: 0, top: b.h + 5 }),
};

/**
 * 王都の夜の明かり（家の窓・街路の街灯・職人街の火の明かり）と、職人街の煙突の煙。
 * 返す関数に、夜の度合い（0〜1）と経過秒を毎フレーム渡す。画質が低いほど、窓も煙も減らす
 */
export function createCityLights(scene: Scene, terrain: Terrain, level: GraphicsLevel): (night: number, dt: number) => void {
  const glow = new NightGlow(scene, "cityLights");
  const halo = new NightGlow(scene, "cityHalo", 0.35, true, false);
  const tier = DECOR_TIER[level];
  // 家の窓：決まった乱数で、明かりをつける窓を選ぶ
  const rnd = seededRandom(97);
  const perHouse = L.windows[level];
  for (const h of HOUSES) {
    if (perHouse === 0) break;
    const { top } = houseGround(h, terrain);
    const n = Math.max(2, Math.floor(h.w / HOUSE_LOOK.windowSpacing));
    for (let k = 0; k < perHouse; k++) {
      if (rnd() > L.windowRate) continue;
      const f = Math.floor(rnd() * h.floors);
      const i = Math.floor(rnd() * n);
      const lx = (i - (n - 1) / 2) * (h.w / n);
      if (f === 0 && Math.abs(lx) < 1.2) continue;
      const p = at(h, top + 0.4, lx, f * (h.h / h.floors) + HOUSE_LOOK.sillY + L.windowH / 2 - 0.1, h.d / 2 + 0.14);
      const m = CreateBox("cw", { width: L.windowW, height: L.windowH, depth: 0.05 }, scene);
      m.position.set(p.x, p.y, p.z);
      m.rotation.y = h.yaw;
      glow.add(m, L.window);
    }
  }
  // 街灯の電球と足元の光の円
  for (const d of CAPITAL_DECOR) {
    if (d.kind !== "lamp" || d.tier > tier) continue;
    const x = CAPITAL_X + d.dx;
    const z = CAPITAL_Z + d.dz;
    const y = terrain.standHeight(x, z);
    const bulb = CreateSphere("cl", { diameter: L.bulb, segments: 4 }, scene);
    bulb.position.set(x, y + DECOR_LOOK.lampPole + 0.25, z);
    glow.add(bulb, L.lamp);
    if (level !== "low") halo.addSoftDisc(x, y + 0.3, z, L.lampGround, L.lamp);
  }
  // 職人街：戸口の火の明かり（地面を照らす円）と、煙突の煙の元になる位置
  const chimneys: Array<{ x: number; y: number; z: number }> = [];
  for (const b of BUILDINGS) {
    if (b.kind !== "smithy" && b.kind !== "kitchen" && b.kind !== "alchemy") continue;
    const cx = PLAZA_X + b.dx;
    const cz = PLAZA_Z + b.dz;
    const hw = b.w / 2;
    const hd = b.d / 2;
    const ground = Math.max(terrain.standHeight(cx - hw, cz - hd), terrain.standHeight(cx + hw, cz - hd), terrain.standHeight(cx - hw, cz + hd), terrain.standHeight(cx + hw, cz + hd));
    const [fx, fz] = local(cx, cz, b.yaw, 0, hd + 1.4);
    const door = CreateBox("cf", { width: L.fireSize, height: L.fireSize, depth: 0.1 }, scene);
    const [dx, dz] = local(cx, cz, b.yaw, -b.w * 0.2, hd + 0.2);
    door.position.set(dx, ground + 1.7, dz);
    door.rotation.y = b.yaw;
    glow.add(door, L.fire);
    if (level !== "low") halo.addSoftDisc(fx, ground + 0.3, fz, L.lampGround * 1.2, L.fire);
    const c = CHIMNEYS[b.kind]?.(b);
    if (c) {
      const [x, z] = local(cx, cz, b.yaw, c.lx, c.lz);
      chimneys.push({ x, y: ground + c.top, z });
    }
  }
  glow.build();
  halo.build();
  const smoke = createSmoke(scene, chimneys, L.smokePuffs[level]);
  return (night, dt) => {
    glow.update(night);
    halo.update(night);
    smoke(dt);
  };
}

/** 煙突の煙：やわらかい灰色の玉が、ゆっくり上って広がりながら消える。1回の描画でまとめて動かす */
function createSmoke(scene: Scene, chimneys: ReadonlyArray<{ x: number; y: number; z: number }>, puffs: number): (dt: number) => void {
  if (chimneys.length === 0 || puffs === 0) return () => {};
  const mesh = CreateSphere("chimneySmoke", { diameter: 1, segments: 4 }, scene);
  const mat = new StandardMaterial("chimneySmoke-mat", scene);
  mat.diffuseColor = Color3.FromHexString(L.smoke);
  mat.emissiveColor = Color3.FromHexString(L.smoke).scale(0.6);
  mat.specularColor = Color3.Black();
  mat.alpha = L.smokeAlpha;
  mat.disableDepthWrite = true;
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const total = chimneys.length * puffs;
  const buf = new Float32Array(total * 16);
  mesh.thinInstanceSetBuffer("matrix", buf, 16, false);
  const m = new Matrix();
  const s = new Vector3();
  const pos = new Vector3();
  let t = 0;
  return (dt) => {
    t += dt;
    let n = 0;
    for (const c of chimneys) {
      for (let i = 0; i < puffs; i++) {
        const phase = (t * L.smokeSpeed / L.smokeRise + i / puffs) % 1;
        const size = L.smokeSize * (0.4 + phase * 1.2) * (1 - phase * phase * phase);
        s.set(size, size * 0.9, size);
        pos.set(c.x + phase * 2.5 + Math.sin(t * 0.7 + i) * 0.3, c.y + phase * L.smokeRise, c.z + Math.cos(t * 0.5 + i * 2) * 0.3);
        Matrix.ComposeToRef(s, Quaternion.Identity(), pos, m);
        m.copyToArray(buf, n * 16);
        n++;
      }
    }
    mesh.thinInstanceBufferUpdated("matrix");
  };
}
