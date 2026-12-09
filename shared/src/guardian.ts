// 大ボス「大樹の守護神」の戦いの場（D4）。聖域の祭壇に触れると入る、入った人たちだけの専用の空間（ダンジョンと同じ仕組み）。
// 外の大陸とは別の座標（m。x：東、z：北）。床は平らで高さ 0。入口の間から短い参道を北へ進むと、柱4本の円い広場に出る。
// 段階・蔦の拘束・森の咆哮（柱の陰）の判定は server が決める。client は同じ式で見た目を出すだけ

import { distToSegment, mapWalkable, type DungeonMap } from "./caveMap.js";
import { PLAYER_RADIUS } from "./constants.js";
import type { RecipeId } from "./craft.js";
import type { DropRule } from "./enemyDefs.js";
import type { EnemyCamp } from "./enemySpawns.js";
import { colToWorld, rowToWorld } from "./terrain.js";
import { weaponBooks } from "./weapons.js";

/** 円い広場の中心と半径（m） */
export const ARENA = { x: 0, z: 34, r: 20 } as const;

export const GUARDIAN_MAP: DungeonMap = {
  halls: [{ x: 0, z: 0, r: 6 }, ARENA],
  corridors: [{ ax: 0, az: 4, bx: 0, bz: 16, halfWidth: 2.6 }],
};

/** 柱4本（広場の中心から斜め4方向）と、柱の太さ（半径 m） */
export const PILLAR_RADIUS = 1.4;
const PILLAR_OFFSET = 9;
export const PILLARS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -PILLAR_OFFSET, z: ARENA.z - PILLAR_OFFSET },
  { x: PILLAR_OFFSET, z: ARENA.z - PILLAR_OFFSET },
  { x: -PILLAR_OFFSET, z: ARENA.z + PILLAR_OFFSET },
  { x: PILLAR_OFFSET, z: ARENA.z + PILLAR_OFFSET },
];

/** その場所に立てるか（広場・参道・入口の間の中で、柱の中ではない）。client の予測と server で同じ式 */
export function isGuardianWalkable(x: number, z: number): boolean {
  if (!mapWalkable(GUARDIAN_MAP, x, z)) return false;
  return !PILLARS.some((p) => Math.hypot(x - p.x, z - p.z) < PILLAR_RADIUS + PLAYER_RADIUS);
}

/**
 * (px, pz) にいる人が、(sx, sz) から見て柱の陰にいるか（森の咆哮を防げるか）。
 * 守護神からその人へ引いた線が、どれかの柱を通っていれば陰
 */
export function behindPillar(sx: number, sz: number, px: number, pz: number): boolean {
  return PILLARS.some((p) => distToSegment(p.x, p.z, sx, sz, px, pz) < PILLAR_RADIUS);
}

/** 入ったとき・倒れて復活するときに立つ場所（入口の間）と、出口・宝箱・帰り道の光 */
export const GUARDIAN_START = { x: 0, z: 0.5, radius: 2.5 } as const;
export const GUARDIAN_EXIT = { x: 0, z: -4 } as const;
export const GUARDIAN_CHEST = { x: 0, z: ARENA.z + 13 } as const;
export const GUARDIAN_BOSS_EXIT = { x: 6, z: ARENA.z + 14 } as const;

/** 守護神（広場の奥で眠っている）。レベル35 */
export const GUARDIAN_CAMPS: readonly EnemyCamp[] = [{ kind: "forest_guardian", level: 35, x: 0, z: ARENA.z + 6, count: 1, spread: 0, facing: Math.PI }];

/** 宝箱の中身（開けた人それぞれに入る）と、レシピ書 */
export const GUARDIAN_CHEST_LOOT: readonly DropRule[] = [
  { item: "guardian_horn", chance: 1, min: 1, max: 1 },
  { item: "guardian_moss_hide", chance: 1, min: 2, max: 2 },
  { item: "sanctuary_flower", chance: 1, min: 1, max: 2 },
  { item: "potion", chance: 1, min: 3, max: 3 },
];
export const GUARDIAN_RECIPE_BOOKS: readonly RecipeId[] = ["moss_hide_armor", ...weaponBooks("warden")];

/** 聖域の祭壇（外の大陸。見どころの祭壇と同じ場所）。ここで触れると戦いの場へ入る。出てきたら祭壇の南に立つ */
export const ALTAR_X = colToWorld(115);
export const ALTAR_Z = rowToWorld(115);

// ---- 段階 ----

/** HP の割合から、今の段階（1：100〜70%、2：70〜40%、3：40〜0%） */
export function guardianPhase(hp: number, maxHp: number): 1 | 2 | 3 {
  const r = maxHp > 0 ? hp / maxHp : 0;
  if (r > 0.7) return 1;
  if (r > 0.4) return 2;
  return 3;
}

// ---- 蔦の拘束（段階2から） ----

/** 拘束の間隔（秒）。最初は段階2に入ってから BIND_FIRST_SEC 秒後 */
export const BIND_EVERY_SEC = 11;
export const BIND_FIRST_SEC = 3;
/** 何もしなければほどけるまでの時間（秒） */
export const BIND_SEC = 2.5;
/** 1回の振りほどき（スペース・「振りほどく」ボタン）で縮む時間（秒）と、受け付ける最短の間隔（秒。連打しすぎの分は数えない） */
export const STRUGGLE_SEC = 0.16;
export const STRUGGLE_MIN_INTERVAL = 0.08;
/** 拘束中に締め付けられる間隔（秒）と、攻撃力の倍率 */
export const BIND_HIT_EVERY_SEC = 0.5;
export const BIND_POWER = 0.35;

/** 振りほどいたあとの、拘束の残り時間（秒） */
export function struggleLeft(holdLeft: number): number {
  return Math.max(0, holdLeft - STRUGGLE_SEC);
}

// ---- 森の咆哮（段階3から） ----

/** 角が光ってから咆哮までの時間（秒）と、咆哮の間隔（秒）、攻撃力の倍率。最初は段階3に入ってから ROAR_FIRST_SEC 秒後 */
export const ROAR_WINDUP_SEC = 3;
export const ROAR_EVERY_SEC = 20;
export const ROAR_FIRST_SEC = 4;
export const ROAR_POWER = 1.6;

// ---- 人数 ----

/** 戦いの場に入れる人数 */
export const GUARDIAN_MAX_PLAYERS = 6;
/** 1人増えるごとに足す、HP と攻撃力の倍率 */
const GUARDIAN_HP_PER_PLAYER = 0.75;
const GUARDIAN_ATTACK_PER_PLAYER = 0.06;

/** 人数に合わせた、守護神と森の精霊の強さの倍率（1人で 1。6人より多くても増えない） */
export function guardianScale(players: number): { hp: number; attack: number } {
  const extra = Math.max(0, Math.min(GUARDIAN_MAX_PLAYERS, Math.floor(players)) - 1);
  return { hp: 1 + GUARDIAN_HP_PER_PLAYER * extra, attack: 1 + GUARDIAN_ATTACK_PER_PLAYER * extra };
}

// ---- 王都の港の船頭 ----

/** 王都の港の船頭の言葉（守護神を倒した記録があるかで変わる） */
export function harborLines(defeated: boolean): readonly string[] {
  if (defeated) return ["守護神を鎮めたのは、あんたか！おかげで海が穏やかになった。", "第2大陸への航路は準備中だ。船の支度ができたら、また声をかけてくれ。"];
  return ["聖域の守護神が荒ぶっているせいか、海が荒れて船を出せないんだ。", "守護神を鎮めてくれたら、第2大陸への航路を開けるんだがな。"];
}
