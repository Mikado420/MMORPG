import type { Scene } from "@babylonjs/core/scene";
import { FARM_HOUSES, STELES, VILLAGE_X, VILLAGE_Z, pickByQuality, type FarmHouseDef } from "@mmorpg/shared";
import type { Terrain } from "../terrain/terrain";
import type { TownLabel } from "../town/buildingMesh";
import { placeAll } from "../decor/thin";
import { Parts, pick } from "../town/parts";
import { HILLS_COLORS as C } from "./hillsConfig";

/** 干し草の山の位置（村の中心からの差、m） */
const HAYSTACKS: Array<[number, number]> = [[-12, -8], [-14, -5], [12, 22], [-30, 4], [16, -30], [-44, -14]];

/** 農家：木組みの壁と、麦わら色の屋根 */
function farmHouse(p: Parts, b: FarmHouseDef, v: number): void {
  p.box(pick(C.houseWalls, v), b.w, b.h, b.d, 0, b.h / 2, 0);
  for (const sx of [-1, 1]) p.box(C.houseTimber, 0.3, b.h, 0.3, (sx * b.w) / 2, b.h / 2, b.d / 2);
  p.box(C.houseTimber, b.w, 0.3, 0.3, 0, b.h * 0.55, b.d / 2);
  p.roof(C.houseRoof, b.w, b.d, 3.4, b.h, 1.6);
  p.box(C.door, 1.5, 2.6, 0.3, -b.w * 0.2, 1.3, b.d / 2 + 0.05);
  p.box(C.window, 1.2, 1.1, 0.3, b.w * 0.25, 2.6, b.d / 2 + 0.05);
}

/** 納屋：赤い壁、大きな戸、黒っぽい屋根 */
function barn(p: Parts, b: FarmHouseDef): void {
  p.box(C.barnWall, b.w, b.h, b.d, 0, b.h / 2, 0);
  p.roof(C.barnRoof, b.w, b.d, 4.5, b.h, 1.4);
  p.box(C.door, b.w * 0.36, b.h * 0.7, 0.3, 0, b.h * 0.35, b.d / 2 + 0.05);
  p.box("#F4EEDC", b.w * 0.36, 0.3, 0.32, 0, b.h * 0.35, b.d / 2 + 0.1, 0, 0.6);
  p.box("#F4EEDC", b.w * 0.36, 0.3, 0.32, 0, b.h * 0.35, b.d / 2 + 0.1, 0, -0.6);
}

/**
 * 風車の丘の農村：家・納屋・井戸・干し草を置く（見た目だけ）。quality で家を減らす。
 * 名前を出す場所（村と石碑）を返す
 */
export function createVillage(scene: Scene, terrain: Terrain, quality: number): TownLabel[] {
  pickByQuality(FARM_HOUSES, quality).forEach((b, i) => {
    const x = VILLAGE_X + b.dx;
    const z = VILLAGE_Z + b.dz;
    const p = new Parts(scene);
    if (b.barn) barn(p, b);
    else farmHouse(p, b, i);
    const hw = b.w / 2;
    const hd = b.d / 2;
    const ground = Math.min(
      terrain.standHeight(x - hw, z - hd),
      terrain.standHeight(x + hw, z - hd),
      terrain.standHeight(x - hw, z + hd),
      terrain.standHeight(x + hw, z + hd),
    );
    // 坂でも浮かないよう、足元に土台を足す
    p.box(C.millBase, b.w + 0.8, 4, b.d + 0.8, 0, -1.9, 0);
    const mesh = p.build(`farm-${i}`);
    mesh.position.set(x, ground, z);
    // 正面（+z）を村の中心へ向ける
    mesh.rotation.y = Math.atan2(VILLAGE_X - x, VILLAGE_Z - z);
    mesh.freezeWorldMatrix();
  });

  // 村の中心の井戸と、まわりの干し草
  const p = new Parts(scene);
  p.cyl(C.well, 2.4, 2.6, 1, 0, 0.5, 0, 10);
  p.cyl(C.water, 1.8, 1.8, 0.1, 0, 0.95, 0, 10);
  for (const sx of [-1, 1]) p.box(C.houseTimber, 0.2, 2.2, 0.2, sx * 1.1, 1.6, 0);
  p.roof(C.houseRoof, 2.2, 1.6, 0.9, 2.6, 0.4);
  const props = p.build("villageProps");
  props.position.set(VILLAGE_X, terrain.standHeight(VILLAGE_X, VILLAGE_Z) - 0.1, VILLAGE_Z);
  props.freezeWorldMatrix();
  const hay = new Parts(scene);
  hay.cyl(C.hay, 1.6, 2, 1.6, 0, 0.8, 0, 8);
  hay.sphere(C.hay, 1.7, 0, 1.6, 0, 0.5);
  const hayMesh = hay.build("haystack");
  placeAll(
    hayMesh,
    HAYSTACKS.map(([dx, dz]) => {
      const x = VILLAGE_X + dx;
      const z = VILLAGE_Z + dz;
      return { x, y: terrain.standHeight(x, z) - 0.1, z, yaw: 0, sx: 1, sy: 1, sz: 1 };
    }),
  );

  const farm = STELES.farm;
  return [
    { id: "village", name: "風車の丘の農村", x: VILLAGE_X, z: VILLAGE_Z - 10, y: terrain.standHeight(VILLAGE_X, VILLAGE_Z) + 5 },
    { id: "stele-farm", name: "転移の石碑", x: farm.x, z: farm.z, y: terrain.standHeight(farm.x, farm.z) + 2 },
  ];
}
