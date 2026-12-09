// 見どころ・採取・採掘・釣り・宝箱（C4）。位置は地形図の生成スクリプト（tools/map-01-terrain.py）の POI の一覧と同じ座標（マスの番号）。
// 採れるもの・開けたときの中身・復活の時間をここで決める。決まりごとの判定（近さ・復活・開けたか）は server

import { HIDDEN_CHESTS } from "./hiddenChests.js";
import type { ItemId } from "./items.js";
import { RING, RING_PILLARS, RING_TABLET, RING_VAULT_DEPTH, RING_VAULT_LOOT, TOWER, TOWER_CHEST, TOWER_CHEST_LOOT } from "./plainsSites.js";
import { colToWorld, rowToWorld, worldToCol, worldToRow } from "./terrain.js";

/** 場所の種類：見どころ・採取・採掘・釣り・宝箱 */
export type PoiKind = "sight" | "gather" | "mine" | "fish" | "chest";

/** 見どころの見た目と働き（statue は祈ると強化、rest は行商人の店、spring は水を飲むと MP が回復、altar は聖域の祭壇（D4 までは「守護神が眠っている」と出すだけ）、ほかは眺めるだけ） */
export type SightLook =
  | "wreck"
  | "hut"
  | "ranch"
  | "lighthouse"
  | "ledge"
  | "seacave"
  | "statue"
  | "rest"
  | "shrine"
  | "fairy"
  | "lumber"
  | "hunter"
  | "cape"
  | "spring"
  | "altar"
  | "grave"
  | "tower"
  | "ring"
  | "pillar"
  | "tablet";

/** 採れるもの1種類ぶん（min〜max 個） */
export interface PoiYield {
  item: ItemId;
  min: number;
  max: number;
}

/** 宝箱の中身（決まったもの） */
export interface ChestLoot {
  gold: number;
  items: Array<{ item: ItemId; count: number }>;
}

export interface PoiDef {
  /** 保存に使う名前（種類とマスの番号で決まる。変えない） */
  id: string;
  kind: PoiKind;
  name: string;
  /** 地形図のマスの番号 */
  col: number;
  row: number;
  /** 位置（m） */
  x: number;
  z: number;
  /** 見どころの見た目 */
  look?: SightLook;
  /** 採取・採掘で採れるもの */
  yields?: PoiYield[];
  /** 宝箱の中身 */
  loot?: ChestLoot;
  /** 開けるのに必要な仕掛け（ring：古い石の環の石柱を順に触れて、地下への階段を開けた人だけ） */
  lock?: "ring";
  /** 宝箱を地面より深く置く量（m。見た目だけ。地下の小部屋） */
  sink?: number;
  /** 石の環の石柱の番号（RING_PILLARS の番号） */
  pillar?: number;
}

// ---- 数値（仮） ----

/** 近づくと「使う」ボタンが出る距離（m。場所の中心から） */
export const POI_USE_RANGE = 4;
/** server が受け付ける距離（m）。歩いてずれるぶんを少し足す */
export const POI_SERVER_RANGE = 6;

/** 採取・採掘にかかる時間（秒）。始めてから終わるまで、離れないで待つ */
export const GATHER_SEC = 2.5;
export const MINE_SEC = 3.5;
/** 終わらせてよい最短の割合（client が時間を縮めて送るのを防ぐ。ずれのぶん少し短くてよい） */
export const POI_MIN_TIME_RATIO = 0.8;
/** 始めてから、この時間（秒）を過ぎたら無効 */
export const POI_SESSION_MAX_SEC = 30;

/** 取ったあと、その人にはこの時間（秒）採れない（人ごとに復活する） */
export const GATHER_RESPAWN_SEC = 240;
export const MINE_RESPAWN_SEC = 480;
export const FISH_RESPAWN_SEC = 20;

/** 釣り：合図が出るまでの待ち時間（秒。始めるたびに server が決める）と、合図のあと押せる時間（秒） */
export const FISH_WAIT_MIN_SEC = 2;
export const FISH_WAIT_MAX_SEC = 5;
export const FISH_WINDOW_SEC = 1.2;
/** 通信のずれのぶん、押せる時間に足す（秒）。合図の前に押したら失敗 */
export const FISH_LATENCY_SLACK_SEC = 0.5;
/** レイクトラウトが釣れる確率 */
export const FISH_BIG_CHANCE = 0.2;

/** 女神像で祈ると、この時間（秒）のあいだ、攻撃力が上がり、受けるダメージが減る */
export const BLESS_SEC = 120;
export const BLESS_ATTACK_MULT = 1.15;
export const BLESS_DAMAGE_TAKEN_MULT = 0.85;
/** 一度祈ったら、その人はこの時間（秒）祈れない */
export const BLESS_RESPAWN_SEC = 300;

/** 精霊の泉で水を飲むと MP が満タンになる。一度飲んだら、その人はこの時間（秒）飲めない */
export const SPRING_RESPAWN_SEC = 90;

/** 見どころの名前（名前のない採取地などは種類の名前を使う） */
const KIND_NAME: Record<PoiKind, string> = { sight: "見どころ", gather: "採取地", mine: "採掘場", fish: "釣り場", chest: "宝箱" };

/**
 * 場所を作る。地形図のマスの位置が海や崖に掛かっていて歩いて行けないものは、shift（m。x：東、z：北）で
 * 一番近い歩ける岸へ寄せる（id はマスの番号のまま。テストで、どの場所にも歩いて行けることを確かめている）
 */
function def(kind: PoiKind, col: number, row: number, name: string, extra: Partial<PoiDef> = {}, shift: readonly [number, number] = [0, 0]): PoiDef {
  const x = colToWorld(col) + shift[0];
  const z = rowToWorld(row) + shift[1];
  return { id: `${kind}_${col}_${row}`, kind, name: name || KIND_NAME[kind], col, row, x, z, ...extra };
}

/** 地形図のマスの番号でなく、位置（m）で置く場所（草原の新しい場所。H8）。id は名前で決める */
function site(kind: PoiKind, id: string, name: string, x: number, z: number, extra: Partial<PoiDef> = {}): PoiDef {
  return { id: `${kind}_${id}`, kind, name, col: Math.round(worldToCol(x)), row: Math.round(worldToRow(z)), x, z, ...extra };
}

const sight = (col: number, row: number, name: string, look: SightLook, shift?: readonly [number, number]): PoiDef =>
  def("sight", col, row, name, { look }, shift);
const gather = (col: number, row: number, name: string, item: ItemId, min: number, max: number): PoiDef =>
  def("gather", col, row, name, { yields: [{ item, min, max }] });
const mine = (col: number, row: number, name: string, item: ItemId, min: number, max: number, shift?: readonly [number, number]): PoiDef =>
  def("mine", col, row, name, { yields: [{ item, min, max }] }, shift);
const fish = (col: number, row: number, name: string, shift?: readonly [number, number]): PoiDef => def("fish", col, row, name, {}, shift);
const chest = (col: number, row: number, loot: ChestLoot, shift?: readonly [number, number]): PoiDef => def("chest", col, row, "", { loot }, shift);

/** すべての場所。見どころは、草原・風車の丘・海岸・鏡の湖・古樹の森の分 */
export const POIS: readonly PoiDef[] = [
  // 小さな見どころ
  sight(95, 905, "難破船の浜", "wreck"),
  sight(300, 925, "河口の漁師小屋", "hut"),
  sight(650, 905, "王都の牧場", "ranch"),
  sight(880, 885, "崖の灯台", "lighthouse"),
  sight(955, 780, "海鳥の岩棚", "ledge"),
  sight(970, 590, "海食洞", "seacave"),
  sight(370, 830, "風化した女神像", "statue"),
  sight(530, 740, "旅人の休憩所", "rest"),
  sight(610, 470, "森の入口の祠", "shrine"),
  // 採取
  gather(795, 930, "潮だまり", "tide_shell", 2, 3),
  gather(285, 300, "森のハーブ", "herb", 2, 4),
  gather(845, 805, "果樹園", "orchard_fruit", 2, 4),
  gather(290, 700, "ハーブの群生地", "herb", 3, 5),
  gather(510, 200, "ヒカリゴケの採取地", "glow_moss", 2, 3),
  gather(190, 925, "", "tide_shell", 2, 3),
  gather(55, 800, "", "tide_shell", 1, 3),
  gather(395, 330, "", "herb", 2, 4),
  // 採掘
  mine(45, 320, "海辺の岩場", "rock_salt", 2, 4, [-8, 5]),
  mine(935, 380, "", "iron_ore", 2, 3),
  // 釣り
  fish(60, 520, "西岸の釣り場", [-8, -8]),
  fish(240, 820, ""),
  fish(560, 345, ""),
  // 宝箱（中身は決まっている）
  chest(450, 445, { gold: 120, items: [{ item: "potion", count: 2 }] }),
  chest(605, 830, { gold: 80, items: [{ item: "herb", count: 3 }] }),
  chest(885, 62, { gold: 300, items: [{ item: "iron_ore", count: 3 }] }),
  chest(130, 560, { gold: 150, items: [{ item: "potion", count: 1 }, { item: "rock_salt", count: 2 }] }, [-8, -22]),
  chest(760, 360, { gold: 200, items: [{ item: "glow_moss", count: 2 }] }),
  // 鏡の湖の見どころ（C5。並びの番号を変えないよう最後に足す）。インプの石の輪は、今は見た目だけ
  sight(340, 420, "インプの石の輪", "fairy"),
  // 古樹の森の見どころ（C7）。北の岬・精霊の泉は崖の上なので、一番近い歩いて行ける所へ寄せる。精霊の泉は MP が回復する
  sight(650, 380, "木こりの野営地", "lumber"),
  sight(680, 235, "狩人の小屋", "hunter"),
  sight(500, 35, "北の岬", "cape", [8, 20]),
  sight(360, 45, "精霊の泉", "spring", [-2, -29]),
  // 守護神の聖域の祭壇（D3）。窪地の真ん中。D4 で大ボスの入口になる
  sight(115, 115, "聖域の祭壇", "altar"),
  // 古い墓所（E6）。森の北の外れ。夜は骸骨兵が出る
  sight(700, 130, "古い墓所", "grave"),
  // 隠し宝箱（H7。hiddenChests.ts）。草原・風車の丘・王都のまわり
  ...HIDDEN_CHESTS.map((c) => chest(c.col, c.row, c.loot)),
  // 草原の新しい場所（H8。plainsSites.ts）：崩れた見張り塔（頂上の宝箱）と、古い石の環（石柱・石碑・地下の宝箱）
  site("sight", "tower", "崩れた見張り塔", TOWER.x, TOWER.z, { look: "tower" }),
  site("chest", "tower_top", "見張り塔の宝箱", TOWER_CHEST.x, TOWER_CHEST.z, { loot: TOWER_CHEST_LOOT }),
  site("sight", "ring", "古い石の環", RING.x, RING.z, { look: "ring" }),
  ...RING_PILLARS.map((p, i) => site("sight", `ring_pillar_${i}`, p.name, p.x, p.z, { look: "pillar", pillar: i })),
  site("sight", "ring_tablet", "古い石碑", RING_TABLET.x, RING_TABLET.z, { look: "tablet" }),
  site("chest", "ring_vault", "地下の小部屋の宝箱", RING.x, RING.z, { loot: RING_VAULT_LOOT, lock: "ring", sink: RING_VAULT_DEPTH }),
];

const BY_ID = new Map(POIS.map((p) => [p.id, p]));

export function poiById(id: unknown): PoiDef | null {
  return typeof id === "string" ? (BY_ID.get(id) ?? null) : null;
}

/** (x, z) から range（m）以内で一番近い場所（なければ null）。filter で種類をしぼれる */
export function nearestPoi(x: number, z: number, range = POI_USE_RANGE, filter?: (p: PoiDef) => boolean): PoiDef | null {
  let best: PoiDef | null = null;
  let bestD = range;
  for (const p of POIS) {
    if (filter && !filter(p)) continue;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d <= bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

/** その場所で何かできるか（眺めるだけの見どころは false） */
export function isUsablePoi(p: PoiDef): boolean {
  return p.kind !== "sight" || p.look === "statue" || p.look === "spring" || p.look === "pillar";
}

/** 取ったあと、その人が次に使えるまでの時間（秒）。宝箱は一度きりなので 0 */
export function poiRespawnSec(p: PoiDef): number {
  switch (p.kind) {
    case "gather":
      return GATHER_RESPAWN_SEC;
    case "mine":
      return MINE_RESPAWN_SEC;
    case "fish":
      return FISH_RESPAWN_SEC;
    case "sight":
      return p.look === "statue" ? BLESS_RESPAWN_SEC : p.look === "spring" ? SPRING_RESPAWN_SEC : 0;
    default:
      return 0;
  }
}

/** 採取・採掘にかかる時間（秒） */
export function poiWorkSec(p: PoiDef): number {
  return p.kind === "mine" ? MINE_SEC : GATHER_SEC;
}

/** 採取・採掘で採れるもの（rng は 0 以上 1 未満） */
export function rollYield(p: PoiDef, rng: () => number): Array<{ item: ItemId; count: number }> {
  return (p.yields ?? []).map((y) => ({ item: y.item, count: y.min + Math.floor(rng() * (y.max - y.min + 1)) }));
}

/** 釣れた魚（rng は 0 以上 1 未満） */
export function rollFish(rng: () => number): ItemId {
  return rng() < FISH_BIG_CHANCE ? "fish_big" : "fish_small";
}

/** 釣り：合図が出るまでの待ち時間（秒） */
export function rollFishWait(rng: () => number): number {
  return FISH_WAIT_MIN_SEC + rng() * (FISH_WAIT_MAX_SEC - FISH_WAIT_MIN_SEC);
}

/** 釣り：合図から reaction 秒後に押した（合図の前なら負の数）とき、釣れるか */
export function fishCaught(reactionSec: number): boolean {
  return reactionSec >= 0 && reactionSec <= FISH_WINDOW_SEC + FISH_LATENCY_SLACK_SEC + 1e-6;
}

/** 使えなかった理由 */
export type PoiFailReason = "dead" | "far" | "unknown" | "cooldown" | "opened" | "busy" | "no_session" | "too_fast" | "expired" | "missed" | "early" | "nothing" | "bag" | "sleeping" | "locked";
