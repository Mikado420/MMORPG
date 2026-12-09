import type { Scene } from "@babylonjs/core/scene";
import { FOREST_BUILDINGS, FOREST_VILLAGE_X, FOREST_VILLAGE_Z, STELES, pickByQuality, type ForestBuildingDef } from "@mmorpg/shared";
import type { Terrain } from "../terrain/terrain";
import type { TownLabel } from "../town/buildingMesh";
import { Parts, pick } from "../town/parts";
import { FOREST_VILLAGE_COLORS as C } from "./forestConfig";

/** 丸太の家：石の土台、丸太を積んだ壁（端に切り口）、苔の載った屋根、灯りのともる窓 */
function cabin(p: Parts, b: ForestBuildingDef, v: number): void {
  p.box(C.stone, b.w + 0.4, 0.6, b.d + 0.4, 0, 0.3, 0);
  const logs = Math.round(b.h / 0.5);
  for (let k = 0; k < logs; k++) {
    const y = 0.85 + k * 0.5;
    p.box(pick(C.log, v + k), b.w, 0.48, b.d, 0, y, 0);
    for (const sx of [-1, 1]) p.cyl(C.logEnd, 0.5, 0.5, 0.2, (sx * (b.w + 0.1)) / 2, y, b.d / 2 - 0.2, 6).rotation.z = Math.PI / 2;
  }
  const top = 0.6 + logs * 0.5;
  p.roof(v % 3 === 2 ? C.roofAlt : C.roof, b.w, b.d, 3, top, 1.5);
  p.sphere(C.moss, 2.2, b.w * 0.2, top + 1.1, b.d * 0.15, 0.4);
  p.box(C.door, 1.4, 2.3, 0.3, -b.w * 0.2, 1.75, b.d / 2 + 0.05);
  p.box(C.window, 1, 0.9, 0.3, b.w * 0.25, 2.6, b.d / 2 + 0.05);
  // 薪の山
  for (let k = 0; k < 3; k++) p.cyl(C.logEnd, 0.35, 0.35, 1.6, b.w / 2 + 0.6, 0.25 + k * 0.32, -0.8 + (k % 2) * 0.35, 6).rotation.x = Math.PI / 2;
}

/** ハーブの店：家に、葉の看板・吊るしたハーブの束・鉢植えの並んだ台を足す */
function herbShop(p: Parts, b: ForestBuildingDef): void {
  cabin(p, b, 0);
  p.box(C.log[0], 0.15, 0.15, 1.6, b.w * 0.45, 3.9, b.d / 2 + 0.8);
  p.box(C.sign, 1.6, 0.8, 0.12, b.w * 0.45, 3.3, b.d / 2 + 1.5);
  p.sphere(C.herb[0], 0.7, b.w * 0.45, 3.3, b.d / 2 + 1.58, 0.35);
  p.box(C.log[1], b.w * 0.8, 0.12, 0.12, 0, 3.6, b.d / 2 + 0.6);
  for (let k = 0; k < 5; k++) p.cyl(pick(C.herb, k), 0.1, 0.4, 0.8, -b.w * 0.35 + k * (b.w * 0.17), 3.1, b.d / 2 + 0.6, 5);
  p.box(C.log[2], 3.2, 0.9, 1, -b.w * 0.15, 0.45, b.d / 2 + 1.6);
  for (let k = 0; k < 4; k++) {
    const x = -b.w * 0.15 - 1.2 + k * 0.8;
    p.cyl(C.pot, 0.45, 0.35, 0.4, x, 1.1, b.d / 2 + 1.6, 6);
    p.sphere(k % 2 ? C.flower : pick(C.herb, k), 0.5, x, 1.45, b.d / 2 + 1.6, 0.8);
  }
}

/** 調合室：家に、石の煙突・外に置いた大釜（光る薬）・薬びんの並んだ棚を足す */
function alchemy(p: Parts, glow: Parts, b: ForestBuildingDef): void {
  cabin(p, b, 1);
  p.box(C.stone, 1.2, 6.5, 1.2, b.w * 0.3, 3.8, -b.d * 0.25);
  p.cyl(C.cauldron, 1.6, 1.2, 1, -b.w * 0.25, 0.9, b.d / 2 + 1.8, 10);
  for (const sx of [-1, 0, 1]) p.box(C.cauldron, 0.15, 0.5, 0.15, -b.w * 0.25 + sx * 0.55, 0.25, b.d / 2 + 1.8 + (sx === 0 ? 0.55 : -0.3));
  glow.cyl(C.brew, 1.35, 1.35, 0.1, -b.w * 0.25, 1.38, b.d / 2 + 1.8, 10);
  glow.sphere(C.smoke, 0.6, -b.w * 0.25 + 0.2, 2.1, b.d / 2 + 1.9, 1);
  glow.sphere(C.smoke, 0.45, -b.w * 0.25 - 0.1, 2.7, b.d / 2 + 1.7, 1);
  p.box(C.log[1], 2.6, 0.12, 0.6, b.w * 0.25, 1.4, b.d / 2 + 0.5);
  for (let k = 0; k < 4; k++) glow.cyl(pick(C.flask, k), 0.18, 0.3, 0.45, b.w * 0.25 - 0.9 + k * 0.6, 1.7, b.d / 2 + 0.5, 6);
}

/** 建物の足元の高さ（四隅の低い所に合わせ、土台で坂を埋める） */
function footing(terrain: Terrain, x: number, z: number, b: ForestBuildingDef): number {
  const hw = b.w / 2;
  const hd = b.d / 2;
  return Math.min(
    terrain.standHeight(x - hw, z - hd),
    terrain.standHeight(x + hw, z - hd),
    terrain.standHeight(x - hw, z + hd),
    terrain.standHeight(x + hw, z + hd),
  );
}

/** 広場の灯り（柱と、光るランタン） */
function lanterns(scene: Scene, terrain: Terrain): void {
  const spots: Array<[number, number]> = [[8, 4], [-4, -8], [10, -4], [-8, 8]];
  for (const [dx, dz] of spots) {
    const x = FOREST_VILLAGE_X + dx;
    const z = FOREST_VILLAGE_Z + dz;
    const p = new Parts(scene);
    const g = new Parts(scene);
    p.box(C.fence, 0.25, 2.6, 0.25, 0, 1.3, 0);
    p.box(C.fence, 0.8, 0.15, 0.15, 0.3, 2.5, 0);
    g.sphere(C.lantern, 0.45, 0.6, 2.2, 0);
    const y = terrain.standHeight(x, z);
    for (const [parts, name, glow] of [[p, "forestLampPost", 0], [g, "forestLamp", 0.9]] as const) {
      const m = parts.build(`${name}-${dx}-${dz}`, glow);
      m.position.set(x, y, z);
      m.freezeWorldMatrix();
    }
  }
}

/**
 * 森の村：丸太の家・ハーブの店・調合室と、広場の灯りを置く（見た目だけ）。quality で家を減らす。
 * 名前を出す場所（村・薬草屋・調合室・石碑）を返す
 */
export function createForestVillage(scene: Scene, terrain: Terrain, quality: number): TownLabel[] {
  const labels: TownLabel[] = [];
  pickByQuality(FOREST_BUILDINGS, quality).forEach((b, i) => {
    const x = FOREST_VILLAGE_X + b.dx;
    const z = FOREST_VILLAGE_Z + b.dz;
    const p = new Parts(scene);
    const glow = new Parts(scene);
    if (b.kind === "herb") herbShop(p, b);
    else if (b.kind === "alchemy") alchemy(p, glow, b);
    else cabin(p, b, i);
    p.box(C.stone, b.w + 0.8, 4, b.d + 0.8, 0, -1.9, 0);
    const y = footing(terrain, x, z, b);
    // 正面（+z）を村の中心へ向ける
    const yaw = Math.atan2(FOREST_VILLAGE_X - x, FOREST_VILLAGE_Z - z);
    for (const [parts, name, g] of [[p, `forest-${b.kind}-${i}`, 0], [glow, `forest-${b.kind}-glow-${i}`, 0.85]] as const) {
      if (parts.count === 0) continue;
      const m = parts.build(name, g);
      m.position.set(x, y, z);
      m.rotation.y = yaw;
      m.freezeWorldMatrix();
    }
    if (b.kind !== "house") {
      labels.push({ id: `forest-${b.kind}`, name: b.kind === "herb" ? "薬草屋" : "調合室", x, z, y: terrain.standHeight(x, z) + b.h + 4 });
    }
  });
  lanterns(scene, terrain);
  const s = STELES.forest;
  labels.push(
    { id: "forest-village", name: "森の村", x: FOREST_VILLAGE_X, z: FOREST_VILLAGE_Z - 6, y: terrain.standHeight(FOREST_VILLAGE_X, FOREST_VILLAGE_Z) + 5 },
    { id: "stele-forest", name: "転移の石碑", x: s.x, z: s.z, y: terrain.standHeight(s.x, s.z) + 2 },
  );
  return labels;
}
