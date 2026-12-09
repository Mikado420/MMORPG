// 風の欠片（H7）。第1大陸に30個。岩の上・木の根元・崖の下・橋の下・建物の裏など、少し探さないと見つからない所に置く。
// 拾ったかどうかを決めて保存するのは server（保存データの shards）。拾った欠片は、その人には二度と出ない。
// 10・20・30個で、冒険者ギルドの受付からごほうびをもらえる（もらったかどうかも server が保存する）

import type { ItemId } from "./items.js";
import { TOWER_SHARD } from "./plainsSites.js";
import { NPCS, npcSpot } from "./town.js";

export interface WindShard {
  /** 保存に使う名前（変えない） */
  id: string;
  /** 位置（m） */
  x: number;
  z: number;
}

/** 近づくと光と音で気づける距離（m。client の見た目だけ） */
export const SHARD_SENSE_RANGE = 15;
/** 拾える距離（m）。server が受け付ける距離は、歩いてずれるぶんを少し足す */
export const SHARD_PICK_RANGE = 3.5;
export const SHARD_SERVER_RANGE = 6;
/** 受付と話せる距離（m。server が受け付ける。受付の位置は town.ts の receptionist） */
export const SHARD_REWARD_RANGE = 8;

/** 風の欠片の位置。最初の15個は草原・風車の丘・王都のまわり（4つ目は崩れた見張り塔の頂上）、あとの15個は森・湖・海岸など */
const SPOTS: ReadonlyArray<readonly [number, number]> = [
  [273, 71], [215, -46], [-273, -124], [TOWER_SHARD.x, TOWER_SHARD.z], [585, -124], [371, -278], [-388, -278], [-57, -376],
  [702, -397], [839, -319], [-193, -512], [431, -512], [117, -746], [780, -649], [-30, -562],
  [36, 579], [38, 946], [-257, 872], [-694, 686], [-705, -389], [-650, -200], [922, -164], [421, 755],
  [376, 509], [282, 256], [-868, -66], [-901, 384], [851, 224], [-91, 734], [-302, 178],
];

export const WIND_SHARDS: readonly WindShard[] = SPOTS.map(([x, z], i) => ({ id: `shard_${String(i + 1).padStart(2, "0")}`, x, z }));

export const WIND_SHARD_TOTAL = WIND_SHARDS.length;

/** 保存できる欠片の記録の最大数（おかしな保存データで膨らまないように） */
export const SHARD_SAVE_MAX = WIND_SHARD_TOTAL;

const SHARD_IDS: ReadonlySet<string> = new Set(WIND_SHARDS.map((s) => s.id));

export function isShardId(v: unknown): v is string {
  return typeof v === "string" && SHARD_IDS.has(v);
}

export function shardById(id: unknown): WindShard | null {
  return typeof id === "string" ? (WIND_SHARDS.find((s) => s.id === id) ?? null) : null;
}

/** ごほうびの内容。gold・items はそのまま持ち物へ、recipe は料理のレシピ書、equip は防具 */
export interface ShardReward {
  /** 何個集めたらもらえるか（保存に使う。変えない） */
  count: number;
  gold: number;
  items: ReadonlyArray<{ item: ItemId; count: number }>;
  /** 覚える料理のレシピ（dish.ts の DishId） */
  dish?: "wind_salad";
  /** もらう防具（equipment.ts の EquipId） */
  equip?: "verdant_cloak";
  /** 画面に出す説明 */
  text: string;
}

export const SHARD_REWARDS: readonly ShardReward[] = [
  { count: 10, gold: 500, items: [{ item: "potion", count: 5 }], text: "お金 500 とポーション 5個" },
  { count: 20, gold: 0, items: [], dish: "wind_salad", text: "料理のレシピ書「翠風のハーブサラダ」" },
  { count: 30, gold: 0, items: [], equip: "verdant_cloak", text: "防具「翠風の外套」" },
];

export function isRewardCount(v: unknown): v is number {
  return typeof v === "number" && SHARD_REWARDS.some((r) => r.count === v);
}

/** 拾った数が collected 個のとき、まだもらっていないごほうびのうち、もらえるもののなかで一番小さいもの */
export function nextClaimable(collected: number, claimed: readonly number[]): ShardReward | null {
  return SHARD_REWARDS.find((r) => collected >= r.count && !claimed.includes(r.count)) ?? null;
}

/** (x, z) から range（m）以内にある、まだ拾っていない欠片 */
export function shardsNear(x: number, z: number, range: number, collected: ReadonlySet<string>): WindShard[] {
  return WIND_SHARDS.filter((s) => !collected.has(s.id) && Math.hypot(s.x - x, s.z - z) <= range);
}

/** ギルドの受付の位置（m）。ごほうびは、ここから SHARD_REWARD_RANGE 以内でもらう */
export function receptionistSpot(): { x: number; z: number } {
  return npcSpot(NPCS.find((n) => n.role === "receptionist")!);
}
