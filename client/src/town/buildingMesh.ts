import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { BUILDINGS, STELE_X, STELE_Z, FOUNTAIN_RADIUS, PLAZA_X, PLAZA_Z, type BuildingDef, type BuildingKind } from "@mmorpg/shared";
import type { Terrain } from "../terrain/terrain";
import { Parts, pick } from "./parts";
import { TOWN_COLORS as C } from "./townConfig";

/** 建物の種類ごとの形。色と形で見分けられるようにする */
type Shape = (p: Parts, b: BuildingDef, variant: number) => void;

const door = (p: Parts, color: string, w: number, h: number, z: number): void => void p.box(color, w, h, 0.3, 0, h / 2, z + 0.05);

const SHAPES: Record<BuildingKind, Shape> = {
  // 冒険者ギルド：大きな石造りの館。赤い屋根と、青い旗
  guild: (p, b) => {
    p.box(C.guildWall, b.w, b.h, b.d, 0, b.h / 2, 0);
    p.box(C.guildTrim, b.w + 0.6, 0.8, b.d + 0.6, 0, b.h, 0);
    p.roof(C.guildRoof, b.w, b.d, 5, b.h + 0.4);
    door(p, C.door, 3, 4.2, b.d / 2);
    for (const sx of [-1, 1]) {
      p.box(C.window, 1.6, 1.8, 0.3, sx * 5, 4.5, b.d / 2 + 0.05);
      p.cyl(C.pole, 0.2, 0.2, 9, sx * (b.w / 2 + 1), 4.5, b.d / 2 + 1);
      p.box(C.banner, 1.6, 3.2, 0.1, sx * (b.w / 2 + 1) + sx * 0.9, 7.4, b.d / 2 + 1);
    }
    p.box(C.gold, 4.4, 1.1, 0.25, 0, 5.6, b.d / 2 + 0.15);
  },
  // 鍛冶場：灰色の石の小屋。大きな煙突と金床
  smithy: (p, b) => {
    p.box(C.smithyWall, b.w, b.h, b.d, 0, b.h / 2, 0);
    p.roof(C.smithyRoof, b.w, b.d, 3.5, b.h);
    p.box(C.chimney, 2, 10, 2, b.w / 2 - 2, 5, -b.d / 4);
    p.box(C.fire, 3.4, 2.2, 0.3, 0, 2.2, b.d / 2 + 0.05);
    door(p, C.door, 2.4, 3.4, b.d / 2 + 0.1);
    p.box(C.anvil, 1.6, 0.9, 0.9, b.w / 2 + 2.2, 0.45, b.d / 2 - 1);
    p.box(C.anvil, 0.7, 0.5, 0.5, b.w / 2 + 2.2, 1.1, b.d / 2 - 1);
    p.box(C.crate, 1.2, 1.2, 1.2, -b.w / 2 - 1.5, 0.6, b.d / 2 - 1);
  },
  // 調理場：クリーム色の壁、オレンジの屋根、湯気の出る煙突
  kitchen: (p, b) => {
    p.box(C.kitchenWall, b.w, b.h, b.d, 0, b.h / 2, 0);
    p.roof(C.kitchenRoof, b.w, b.d, 3.5, b.h);
    p.box(C.chimney, 1.4, 7, 1.4, -b.w / 2 + 2, b.h + 1.5, 0);
    door(p, C.door, 2.2, 3.2, b.d / 2);
    p.box(C.window, 2, 1.6, 0.3, 3, 3.2, b.d / 2 + 0.05);
    p.cyl(C.pot, 1.4, 1.1, 1.2, b.w / 2 + 1.4, 0.6, b.d / 2 - 0.5);
  },
  // 調合室：紫の壁、緑のとんがり屋根、ガラスの球
  alchemy: (p, b) => {
    p.box(C.alchemyWall, b.w, b.h, b.d, 0, b.h / 2, 0);
    p.cyl(C.alchemyRoof, 0, b.w * 1.15, 5.5, 0, b.h + 2.75, 0, 8);
    p.sphere(C.potion, 1.8, b.w / 2 + 1.6, 0.9, b.d / 2 - 0.5);
    p.sphere(C.potionB, 1.3, b.w / 2 + 3, 0.65, b.d / 2 - 1.5);
    door(p, C.door, 2.2, 3.2, b.d / 2);
    p.box(C.window, 1.6, 2, 0.3, -3.2, 3.4, b.d / 2 + 0.05);
  },
  // 転職所：白い神殿。柱が並び、金の尖塔が立つ
  temple: (p, b) => {
    p.box(C.templeStep, b.w + 2, 0.8, b.d + 2, 0, 0.4, 0);
    p.box(C.templeWall, b.w, b.h, b.d, 0, 0.8 + b.h / 2, 0);
    p.roof(C.templeRoof, b.w, b.d, 3.5, b.h + 0.8, 1.6);
    for (const sx of [-1, 1, -0.4, 0.4]) p.cyl(C.templeWall, 0.9, 1, b.h, sx * (b.w / 2 - 0.5), 0.8 + b.h / 2, b.d / 2 + 1.1, 8);
    p.cyl(C.gold, 0, 1.2, 6, 0, b.h + 0.8 + 3.5 + 3, 0, 6);
    p.box(C.glow, 2.4, 4, 0.3, 0, 3, b.d / 2 + 0.05);
  },
  // 市場の屋台：4本の柱と縞の日よけ、台の上の品物
  market: (p, b, v) => {
    const [a, c] = pick(C.awnings, v);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.cyl(C.pole, 0.25, 0.25, b.h, (sx * b.w) / 2, b.h / 2, (sz * b.d) / 2, 6);
    const stripes = 6;
    for (let i = 0; i < stripes; i++) {
      p.box(i % 2 ? c : a, b.w / stripes + 0.02, 0.18, b.d + 1.4, -b.w / 2 + (i + 0.5) * (b.w / stripes), b.h + 0.4, 0.2);
    }
    p.box(C.counter, b.w - 1, 1.1, 1.4, 0, 0.55, 0);
    // 品物：果物の山・並べた魚・たたんだ布（露店ごとに順に変える）
    const kind = v % 3;
    for (let i = 0; i < 4; i++) {
      const x = -1.8 + i * 1.2;
      if (kind === 0) for (const [dx, dy] of [[-0.2, 0], [0.2, 0], [0, 0.3]] as const) p.sphere(pick(C.goods, v + i), 0.45, x + dx, 1.3 + dy, 0);
      else if (kind === 1) p.sphere(C.fish, 0.42, x, 1.25, 0, 0.45).scaling.x = 2.3;
      else for (let k = 0; k < 3; k++) p.box(pick(C.cloths, i + k), 0.95, 0.18, 0.8, x, 1.2 + k * 0.19, 0);
    }
    p.box(C.crate, 1, 1, 1, b.w / 2 + 0.8, 0.5, 1);
  },
};

/** 建物の名前を頭の上に出すための情報 */
export interface TownLabel {
  id: string;
  name: string;
  x: number;
  z: number;
  /** 名前を出す高さ（地面から、m） */
  y: number;
}

/** 噴水：石の水盤、光る水、中央の柱と上の皿 */
function createFountain(scene: Scene, terrain: Terrain): void {
  const stone = new Parts(scene);
  const r = FOUNTAIN_RADIUS;
  stone.cyl(C.fountainStone, r * 2, r * 2.1, 1.0, 0, 0.5, 0, 16);
  stone.cyl(C.fountainStone, 1.1, 1.5, 3.4, 0, 1.7, 0, 10);
  stone.cyl(C.fountainStone, 3.2, 1.2, 0.7, 0, 3.5, 0, 12);
  const water = new Parts(scene);
  water.cyl(C.water, r * 2 - 1.2, r * 2 - 1.2, 0.1, 0, 0.98, 0, 16);
  water.sphere(C.water, 1.6, 0, 4.1, 0, 0.7);
  const y = terrain.standHeight(PLAZA_X, PLAZA_Z);
  for (const [parts, name, glow] of [[stone, "fountain", 0], [water, "fountainWater", 0.45]] as const) {
    const mesh = parts.build(name, glow);
    mesh.position.set(PLAZA_X, y, PLAZA_Z);
    mesh.freezeWorldMatrix();
  }
}

/** 王都の広場（噴水）と名前のある建物・露店を置く。建物の名前の情報を返す（当たり判定があるので、画質では減らさない） */
export function createTown(scene: Scene, terrain: Terrain): TownLabel[] {
  createFountain(scene, terrain);
  const labels: TownLabel[] = [];
  const meshes: Mesh[] = [];
  BUILDINGS.forEach((b, i) => {
    const x = PLAZA_X + b.dx;
    const z = PLAZA_Z + b.dz;
    const p = new Parts(scene);
    SHAPES[b.kind](p, b, i);
    const mesh = p.build(`bld-${b.id}`);
    // 正面（+z）を決めた向きへ。地面は4隅の最も高い所に合わせる
    mesh.rotation.y = b.yaw;
    const hw = b.w / 2;
    const hd = b.d / 2;
    const ground = Math.max(terrain.standHeight(x - hw, z - hd), terrain.standHeight(x + hw, z - hd), terrain.standHeight(x - hw, z + hd), terrain.standHeight(x + hw, z + hd));
    mesh.position.set(x, ground, z);
    // 傾いた土地でも浮かないよう、足元に土台を足す
    const base = new Parts(scene);
    base.box(C.foundation, b.w + 1, 4, b.d + 1, 0, -1.9, 0);
    const baseMesh = base.build(`base-${b.id}`);
    baseMesh.rotation.y = mesh.rotation.y;
    baseMesh.position.set(x, ground, z);
    meshes.push(mesh, baseMesh);
    if (b.name) labels.push({ id: b.id, name: b.name, x, z, y: ground + b.h + (b.kind === "market" ? 0.5 : 4) });
  });
  for (const m of meshes) m.freezeWorldMatrix();
  labels.push({ id: "stele", name: "転移の石碑", x: STELE_X, z: STELE_Z, y: terrain.standHeight(STELE_X, STELE_Z) + 2 });
  return labels;
}
