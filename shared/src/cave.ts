// D1 ゴブリンの洞窟の決まり（B7）：入口の場所、人数による強さ、宝箱の中身、記録の受け渡しの数値。
// 洞窟は、入った人たちだけの専用の部屋（別の Durable Object）。入れるか・宝箱の中身を決めるのは server

import type { RecipeId } from "./craft.js";
import type { DropRule } from "./enemyDefs.js";
import { weaponBooks } from "./weapons.js";

/** 風車の丘の岩場にある、洞窟の入口（大陸の座標。m） */
export const CAVE_ENTRANCE_X = 760;
export const CAVE_ENTRANCE_Z = -104;
/** 洞窟から出てきたときに立つ場所（入口の前。南側） */
export const CAVE_RETURN_X = 760;
export const CAVE_RETURN_Z = -114;
/** 入口からこの距離（m）以内なら、洞窟に入れる */
export const CAVE_ENTER_RANGE = 6;
/** 入るとき、入口からこの距離（m）以内にいる人は、同じ洞窟に後から入れる（一緒に来た仲間） */
export const CAVE_GROUP_RANGE = 15;

/** 1つの洞窟に入れる最大の人数 */
export const CAVE_MAX_PLAYERS = 4;
/** 人数が1人増えるごとに、敵の HP と攻撃力に足す割合（1人のときを 1 として） */
export const CAVE_HP_PER_PLAYER = 0.7;
export const CAVE_ATTACK_PER_PLAYER = 0.1;

/** 人数に合わせた、敵の強さの倍率（1人で 1。CAVE_MAX_PLAYERS より多くても増えない） */
export function caveScale(players: number): { hp: number; attack: number } {
  const extra = Math.max(0, Math.min(CAVE_MAX_PLAYERS, Math.floor(players)) - 1);
  return { hp: 1 + CAVE_HP_PER_PLAYER * extra, attack: 1 + CAVE_ATTACK_PER_PLAYER * extra };
}

/** 後から仲間が入れるのは、洞窟を開いてからこの時間（ミリ秒）まで */
export const CAVE_JOIN_WINDOW_MS = 30 * 60_000;
/** 洞窟から出たあと、この時間（ミリ秒）のうちに外の部屋に入ると、入口の前に立つ（過ぎたら王都） */
export const CAVE_RETURN_WINDOW_MS = 2 * 60_000;
/** 外の部屋が、洞窟に記録を返してもらうのを待つ最大の時間（ミリ秒）。過ぎたら外の部屋の保存を使う */
export const CAVE_EVICT_TIMEOUT_MS = 5000;

/** 洞窟の中で、変わった記録を外の部屋に送って保存してもらう間隔（ミリ秒）。外より短くして、再起動で失う分を減らす */
export const CAVE_SAVE_INTERVAL_MS = 1000;

/** 洞窟から外の部屋への呼び出しが届かなかったとき、やり直す回数（最初の1回を含む）と、やり直すまでの間隔（ミリ秒） */
export const WORLD_LINK_ATTEMPTS = 5;
export const WORLD_LINK_RETRY_MS = 600;

/** 洞窟の部屋に WebSocket でつなぐパス（例：wss://xxx.workers.dev/cave?id=洞窟の番号） */
export const CAVE_PATH = "/cave";

/**
 * 洞窟の番号の形（server が作る UUID）。D1 の洞窟は UUID だけ（これまでの形）、
 * ほかのダンジョンは前に「d2-」のようにダンジョンの名前が付く（shared/src/dungeons.ts）
 */
const CAVE_ID_PATTERN = /^(d[2-9]-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isCaveId(v: unknown): v is string {
  return typeof v === "string" && CAVE_ID_PATTERN.test(v);
}

/** 宝箱の中身（開けた人それぞれに入る） */
export const CAVE_CHEST_LOOT: readonly DropRule[] = [
  { item: "chief_horn", chance: 1, min: 1, max: 1 },
  { item: "old_arrowhead", chance: 1, min: 2, max: 3 },
  { item: "curse_bone", chance: 1, min: 1, max: 2 },
  { item: "crude_iron", chance: 1, min: 2, max: 4 },
];

/** 宝箱のレシピ書（上から順に、まだ覚えていない1つを覚える） */
export const CAVE_RECIPE_BOOKS: readonly RecipeId[] = ["horn_sword", "bone_armor", ...weaponBooks("horn")];

/** 洞窟に入れなかった理由 */
export type CaveEnterFailReason = "dead" | "far" | "full";

/** 洞窟から出られなかった理由 */
export type CaveLeaveFailReason = "dead" | "far";

/** テストのときだけ使う、部屋の更新・再起動をまねる受付のパス（server/src/testRestart.ts） */
export const TEST_RESTART_PATH = "/test/restart";
