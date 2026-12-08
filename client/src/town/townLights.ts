import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Scene } from "@babylonjs/core/scene";
import { BUILDINGS, FOUNTAIN_RADIUS, PLAZA_X, PLAZA_Z, pickByQuality } from "@mmorpg/shared";
import { NIGHT_LIGHTS as L } from "../daynight/dayConfig";
import { NightGlow } from "../daynight/nightGlow";
import type { Terrain } from "../terrain/terrain";
import { Parts } from "./parts";
import { TOWN_COLORS as C } from "./townConfig";

/**
 * 王都の夜の明かり：建物の窓、広場をぐるりと囲む街灯の灯り（夜にだけ現れる）。
 * 街灯の柱は昼も立っている。返す関数に、夜の度合い（0〜1）を毎フレーム渡す
 */
export function createTownLights(scene: Scene, terrain: Terrain, quality: number): (night: number) => void {
  const glow = new NightGlow(scene, "townLights");
  const halo = new NightGlow(scene, "townHalo", 0.35, true, false);
  for (const b of pickByQuality(BUILDINGS, quality)) {
    const x = PLAZA_X + b.dx;
    const z = PLAZA_Z + b.dz;
    const rot = Math.atan2(PLAZA_X - x, PLAZA_Z - z);
    const hw = b.w / 2;
    const hd = b.d / 2;
    const ground = Math.max(terrain.standHeight(x - hw, z - hd), terrain.standHeight(x + hw, z - hd), terrain.standHeight(x - hw, z + hd), terrain.standHeight(x + hw, z + hd));
    const sin = Math.sin(rot);
    const cos = Math.cos(rot);
    // 建物の正面（+z）の、左右の窓。建物の向きに合わせて回す
    for (const sx of b.kind === "market" ? [] : [-1, 1]) {
      const lx = sx * b.w * 0.27;
      const m = CreateBox("tw", { width: 1.5, height: 1.5, depth: 0.1 }, scene);
      m.position.set(x + lx * cos + (hd + 0.2) * sin, ground + b.h * 0.55, z - lx * sin + (hd + 0.2) * cos);
      m.rotation.y = rot;
      glow.add(m, L.window);
    }
  }
  // 広場の街灯
  const poles = new Parts(scene);
  const ring = L.lampRadius + FOUNTAIN_RADIUS;
  const lamps: Array<[number, number, number]> = [];
  for (let i = 0; i < L.lampCount; i++) {
    const a = (i / L.lampCount) * Math.PI * 2;
    const x = PLAZA_X + Math.sin(a) * ring;
    const z = PLAZA_Z + Math.cos(a) * ring;
    const y = terrain.standHeight(x, z);
    poles.cyl(C.pole, 0.3, 0.4, L.lampPoleHeight, x - PLAZA_X, y - 0 + L.lampPoleHeight / 2, z - PLAZA_Z);
    lamps.push([x, y + L.lampPoleHeight + 0.4, z]);
  }
  const poleMesh = poles.build("lampPoles");
  poleMesh.position.set(PLAZA_X, 0, PLAZA_Z);
  poleMesh.freezeWorldMatrix();
  for (const [x, y, z] of lamps) {
    const bulb = CreateSphere("lamp", { diameter: 1.1, segments: 4 }, scene);
    bulb.position.set(x, y, z);
    glow.add(bulb, L.lamp);
    if (quality > 0) {
      halo.addSoftDisc(x, terrain.standHeight(x, z) + 0.3, z, L.lampGroundRadius, L.lamp);
    }
  }
  glow.build();
  halo.build();
  return (night) => {
    glow.update(night);
    halo.update(night);
  };
}
