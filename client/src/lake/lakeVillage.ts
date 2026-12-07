import type { Scene } from "@babylonjs/core/scene";
import {
  LAKE_BUILDINGS,
  LAKE_DOCK_LENGTH,
  LAKE_DOCK_X,
  LAKE_DOCK_Z,
  LAKE_LEVEL,
  LAKE_VILLAGE_X,
  LAKE_VILLAGE_Z,
  STELES,
  pickByQuality,
  type LakeBuildingDef,
} from "@mmorpg/shared";
import type { Terrain } from "../terrain/terrain";
import type { TownLabel } from "../town/buildingMesh";
import { Parts, pick } from "../town/parts";
import { LAKE_VILLAGE_COLORS as C } from "./lakeConfig";

/** 湖畔の家：石の土台、白っぽい壁と木組み、青灰色の屋根。横に魚を干す棚 */
function house(p: Parts, b: LakeBuildingDef, v: number): void {
  p.box(C.stone, b.w + 0.4, 0.6, b.d + 0.4, 0, 0.3, 0);
  p.box(pick(C.walls, v), b.w, b.h, b.d, 0, b.h / 2 + 0.5, 0);
  for (const sx of [-1, 1]) p.box(C.timber, 0.3, b.h, 0.3, (sx * b.w) / 2, b.h / 2 + 0.5, b.d / 2);
  p.roof(v % 3 === 2 ? C.roofAlt : C.roof, b.w, b.d, 3, b.h + 0.5, 1.4);
  p.box(C.door, 1.4, 2.4, 0.3, -b.w * 0.2, 1.7, b.d / 2 + 0.05);
  p.box(C.window, 1.1, 1, 0.3, b.w * 0.25, 2.9, b.d / 2 + 0.05);
  rack(p, b.w / 2 + 1.6, 0);
}

/** 魚を干す棚（2本の柱と横木に、魚を吊るす） */
function rack(p: Parts, x: number, z: number): void {
  for (const sz of [-1.2, 1.2]) p.box(C.timber, 0.15, 2, 0.15, x, 1, z + sz);
  p.box(C.timber, 0.12, 0.12, 2.6, x, 1.95, z);
  for (const k of [-0.8, 0, 0.8]) p.box(C.fish, 0.12, 0.6, 0.3, x, 1.55, z + k);
}

/** 釣り具の店：家に、魚の形の看板・吊るした網・立てかけた釣り竿・樽を足す */
function tackleShop(p: Parts, b: LakeBuildingDef): void {
  house(p, b, 0);
  p.box(C.timber, 0.15, 0.15, 1.6, b.w * 0.45, 3.9, b.d / 2 + 0.8);
  p.box(C.sign, 1.6, 0.8, 0.12, b.w * 0.45, 3.3, b.d / 2 + 1.5);
  p.sphere(C.fish, 0.9, b.w * 0.45, 3.3, b.d / 2 + 1.58, 0.45);
  p.box(C.net, b.w * 0.5, 1.6, 0.06, -b.w * 0.15, 2.8, b.d / 2 + 0.2);
  for (const k of [0, 1, 2]) p.cyl(C.timber, 0.06, 0.09, 3.2, -b.w / 2 - 0.4, 1.6, b.d / 2 - 1 - k * 0.5, 5).rotation.z = 0.25;
  for (const k of [0, 1]) p.cyl(C.plankDark, 0.9, 1, 1.1, b.w / 2 - 0.6 - k * 1.1, 0.55, b.d / 2 + 1.4, 8);
}

/** 調理場：4本の柱の上に屋根、石のかまどと鍋、魚の並んだ台（見た目だけ。料理はまだ作らない） */
function kitchen(p: Parts, b: LakeBuildingDef): void {
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) p.box(C.timber, 0.3, b.h, 0.3, (sx * b.w) / 2, b.h / 2, (sz * b.d) / 2);
  p.roof(C.roofAlt, b.w, b.d, 2.2, b.h, 1.2);
  p.cyl(C.stone, 2, 2.3, 0.9, -1.2, 0.45, 0, 8);
  p.cyl(C.pot, 1.3, 1, 0.9, -1.2, 1.3, 0, 10);
  p.box(C.plank, 2.6, 0.15, 1.2, 1.6, 1, 0.4);
  for (const sx of [-1, 1]) p.box(C.timber, 0.15, 1, 0.15, 1.6 + sx * 1.1, 0.5, 0.4);
  for (const k of [-0.7, 0, 0.7]) p.sphere(C.fish, 0.5, 1.6 + k, 1.12, 0.4, 0.4);
}

/** 建物の足元の高さ（四隅の低い所に合わせ、土台で坂を埋める） */
function footing(terrain: Terrain, x: number, z: number, b: LakeBuildingDef): number {
  const hw = b.w / 2;
  const hd = b.d / 2;
  return Math.min(
    terrain.standHeight(x - hw, z - hd),
    terrain.standHeight(x + hw, z - hd),
    terrain.standHeight(x - hw, z + hd),
    terrain.standHeight(x + hw, z + hd),
  );
}

/** 桟橋：陸の端から北の湖へのびる板の道と杭、横につないだ小舟、先の灯り */
function dock(scene: Scene, terrain: Terrain): void {
  const p = new Parts(scene);
  const glow = new Parts(scene);
  const deck = LAKE_LEVEL + 0.9;
  const land = terrain.standHeight(LAKE_DOCK_X, LAKE_DOCK_Z);
  const len = LAKE_DOCK_LENGTH + 4;
  // 陸の上から始めるので、板の高さは陸の高さに合わせ、水の上では杭で支える
  const top = Math.max(deck, land + 0.15) - land;
  p.box(C.plank, 3, 0.25, len, 0, top, len / 2 - 3);
  for (let k = 0; k < len; k += 3) {
    for (const sx of [-1.35, 1.35]) p.cyl(C.stilt, 0.3, 0.3, top + 4, sx, top - (top + 4) / 2, k - 2, 6);
  }
  // 小舟（桟橋の東につないである）
  const bz = len - 7;
  p.box(C.boat, 1.8, 0.7, 5, 2.9, LAKE_LEVEL - land + 0.2, bz);
  p.box(C.boatInside, 1.4, 0.2, 4.4, 2.9, LAKE_LEVEL - land + 0.5, bz);
  p.cyl(C.boat, 0, 1.3, 1.1, 2.9, LAKE_LEVEL - land + 0.2, bz + 2.9, 4).rotation.x = Math.PI / 2;
  p.box(C.rope, 1.4, 0.06, 0.06, 2, top + 0.2, bz);
  // 先の灯り
  p.box(C.timber, 0.2, 2.6, 0.2, -1.2, top + 1.3, len - 3.4);
  glow.sphere(C.lantern, 0.45, -1.2, top + 2.7, len - 3.4);
  for (const [parts, name, g] of [[p, "lakeDock", 0], [glow, "lakeDockGlow", 0.8]] as const) {
    const m = parts.build(name, g);
    m.position.set(LAKE_DOCK_X, land, LAKE_DOCK_Z);
    m.freezeWorldMatrix();
  }
}

/**
 * 湖畔の村：家・釣り具の店・調理場と、北の桟橋を置く（見た目だけ）。quality で家を減らす。
 * 名前を出す場所（村・店・調理場・桟橋・石碑）を返す
 */
export function createLakeVillage(scene: Scene, terrain: Terrain, quality: number): TownLabel[] {
  const labels: TownLabel[] = [];
  pickByQuality(LAKE_BUILDINGS, quality).forEach((b, i) => {
    const x = LAKE_VILLAGE_X + b.dx;
    const z = LAKE_VILLAGE_Z + b.dz;
    const p = new Parts(scene);
    if (b.kind === "tackle") tackleShop(p, b);
    else if (b.kind === "kitchen") kitchen(p, b);
    else house(p, b, i);
    p.box(C.stone, b.w + 0.8, 4, b.d + 0.8, 0, -1.9, 0);
    const mesh = p.build(`lake-${b.kind}-${i}`);
    mesh.position.set(x, footing(terrain, x, z, b), z);
    // 正面（+z）を村の中心へ向ける
    mesh.rotation.y = Math.atan2(LAKE_VILLAGE_X - x, LAKE_VILLAGE_Z - z);
    mesh.freezeWorldMatrix();
    if (b.kind !== "house") {
      labels.push({ id: `lake-${b.kind}`, name: b.kind === "tackle" ? "釣り具屋" : "調理場", x, z, y: terrain.standHeight(x, z) + b.h + 3.5 });
    }
  });
  // 調理場の火（自分で光る）
  const fire = new Parts(scene);
  fire.cyl(C.fire, 0, 0.8, 0.7, 0, 0.35, 0, 5);
  const kitchenDef = LAKE_BUILDINGS.find((b) => b.kind === "kitchen")!;
  const kx = LAKE_VILLAGE_X + kitchenDef.dx;
  const kz = LAKE_VILLAGE_Z + kitchenDef.dz;
  const a = Math.atan2(LAKE_VILLAGE_X - kx, LAKE_VILLAGE_Z - kz);
  const fireMesh = fire.build("lakeKitchenFire", 0.9);
  // かまど（調理場の中心から左へ 1.2m）の下
  fireMesh.position.set(kx - Math.cos(a) * 1.2, footing(terrain, kx, kz, kitchenDef) + 0.05, kz + Math.sin(a) * 1.2);
  fireMesh.freezeWorldMatrix();

  dock(scene, terrain);
  const lake = STELES.lake;
  const vy = terrain.standHeight(LAKE_VILLAGE_X, LAKE_VILLAGE_Z);
  labels.push(
    { id: "lake-village", name: "湖畔の村", x: LAKE_VILLAGE_X, z: LAKE_VILLAGE_Z - 6, y: vy + 5 },
    { id: "stele-lake", name: "転移の石碑", x: lake.x, z: lake.z, y: terrain.standHeight(lake.x, lake.z) + 2 },
    { id: "lake-dock", name: "桟橋", x: LAKE_DOCK_X, z: LAKE_DOCK_Z + 6, y: LAKE_LEVEL + 3.5 },
  );
  return labels;
}
