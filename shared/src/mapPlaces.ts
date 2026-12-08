// 大きな地図に出す場所（H4）。町と石碑は最初から出し、見どころ・宝箱・洞穴などは、近づいて「見つけた」ものだけ出す。
// 見つけたかどうかを決めて保存するのは server（保存データの found）

import { DUNGEON_ENTRANCES } from "./dungeons.js";
import { POIS } from "./poi.js";
import { STELE_IDS, STELES } from "./steles.js";

/** 場所の種類：町（石碑のある町）・見どころ・宝箱・洞穴などの入口 */
export type MapPlaceKind = "town" | "sight" | "chest" | "dungeon";

export interface MapPlace {
  /** 保存に使う名前（変えない） */
  id: string;
  kind: MapPlaceKind;
  name: string;
  /** 位置（m） */
  x: number;
  z: number;
  /** true なら見つけていなくても最初から地図に出る */
  always: boolean;
}

/** この距離（m）まで近づくと、その場所を見つけたことになる（server が決める） */
export const MAP_FIND_RANGE = 30;

/** 見つけた場所の記録の、保存できる最大数（おかしな保存データで膨らまないように） */
export const MAP_FOUND_MAX = 200;

/** 地図に出す場所すべて。町と石碑は always、そのほかは見つけたら出る */
export const MAP_PLACES: readonly MapPlace[] = [
  ...STELE_IDS.map((id): MapPlace => ({ id: `stele_${id}`, kind: "town", name: STELES[id].name, x: STELES[id].x, z: STELES[id].z, always: true })),
  ...POIS.filter((p) => p.kind === "sight" || p.kind === "chest").map(
    (p): MapPlace => ({ id: p.id, kind: p.kind === "chest" ? "chest" : "sight", name: p.name, x: p.x, z: p.z, always: false }),
  ),
  // 守護獣の祭壇（d4）は、見どころの「聖域の祭壇」と同じ場所なので足さない。d5 は草原の小さな洞穴
  ...(["d1", "d2", "d3", "d5"] as const).map(
    (d): MapPlace => ({ id: `dungeon_${d}`, kind: "dungeon", name: DUNGEON_ENTRANCES[d].name, x: DUNGEON_ENTRANCES[d].x, z: DUNGEON_ENTRANCES[d].z, always: false }),
  ),
];

/** 見つけて記録できる場所（always でないもの）の id */
export const FINDABLE_IDS: ReadonlySet<string> = new Set(MAP_PLACES.filter((p) => !p.always).map((p) => p.id));

export function isFindableId(v: unknown): v is string {
  return typeof v === "string" && FINDABLE_IDS.has(v);
}

/** (x, z) から MAP_FIND_RANGE 以内にある、見つけられる場所の id（もう見つけたものも含む） */
export function findablePlacesNear(x: number, z: number): string[] {
  const out: string[] = [];
  for (const p of MAP_PLACES) {
    if (!p.always && Math.hypot(p.x - x, p.z - z) <= MAP_FIND_RANGE) out.push(p.id);
  }
  return out;
}

/** 地図に出す場所（町・石碑と、見つけたもの） */
export function visiblePlaces(found: Iterable<string>): MapPlace[] {
  const set = new Set(found);
  return MAP_PLACES.filter((p) => p.always || set.has(p.id));
}
