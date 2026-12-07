// 転移の石碑（B6）。一度触れた石碑の間を移動できる。触れたか・移動してよいかを決めるのは server

import { SPAWN_X, SPAWN_Z, STELE_X, STELE_Z } from "./constants.js";
import { colToWorld, rowToWorld } from "./terrain.js";
import { VILLAGE_X, VILLAGE_Z } from "./village.js";

export type SteleId = "capital" | "farm" | "lake" | "forest";

/** 湖畔の村の石碑（地形図の石碑の位置。マス x=140、y=700） */
const LAKE_STELE_X = colToWorld(140);
const LAKE_STELE_Z = rowToWorld(700);

/** 森の村の石碑（地形図の石碑の位置。マス x=525、y=285） */
const FOREST_STELE_X = colToWorld(525);
const FOREST_STELE_Z = rowToWorld(285);

export interface SteleDef {
  id: SteleId;
  /** 行き先の一覧に出す名前 */
  name: string;
  /** 石碑の位置（m） */
  x: number;
  z: number;
  /** 移動してきたときに立つ位置（石碑の前。入れる場所） */
  arriveX: number;
  arriveZ: number;
}

export const STELES: Record<SteleId, SteleDef> = {
  capital: { id: "capital", name: "王都", x: STELE_X, z: STELE_Z, arriveX: SPAWN_X, arriveZ: SPAWN_Z },
  farm: { id: "farm", name: "風車の丘の農村", x: VILLAGE_X + 6, z: VILLAGE_Z + 2, arriveX: VILLAGE_X + 6, arriveZ: VILLAGE_Z - 3 },
  lake: { id: "lake", name: "湖畔の村", x: LAKE_STELE_X, z: LAKE_STELE_Z, arriveX: LAKE_STELE_X - 3, arriveZ: LAKE_STELE_Z - 4 },
  forest: { id: "forest", name: "森の村", x: FOREST_STELE_X, z: FOREST_STELE_Z, arriveX: FOREST_STELE_X - 3, arriveZ: FOREST_STELE_Z - 4 },
};

export const STELE_IDS = Object.keys(STELES) as SteleId[];

/** はじめから使える石碑（復活する場所でもある） */
export const HOME_STELE: SteleId = "capital";

export function isSteleId(v: unknown): v is SteleId {
  return typeof v === "string" && Object.hasOwn(STELES, v);
}

/** この距離（m。石碑の中心から）まで近づくと、石碑に触れたことになる */
export const STELE_TOUCH_RANGE = 4;

/** 石碑から移動できる距離（m）。触れる距離に、歩いてずれるぶんを少し足す */
export const STELE_USE_RANGE = 6;

/** (x, z) から STELE_USE_RANGE 以内にある石碑（なければ null） */
export function steleAt(x: number, z: number, range = STELE_USE_RANGE): SteleDef | null {
  for (const id of STELE_IDS) {
    const s = STELES[id];
    if (Math.hypot(s.x - x, s.z - z) <= range) return s;
  }
  return null;
}

/** 移動できなかった理由 */
export type WarpFailReason = "dead" | "far" | "unknown" | "same";
