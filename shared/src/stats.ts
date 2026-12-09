// ステータス（筋力・器用・敏捷・知力・体力）の決まり：ポイントの数、振る・読む、効果の計算、おすすめ振り。
// 振ってよいかを決めて保存するのは server。client は表示と入力だけ

import { MAX_LEVEL } from "./constants.js";
import {
  STAT_CRIT_MAX,
  STAT_CRIT_PER_POINT,
  STAT_DEFENSE_PER_POINT,
  STAT_EVADE_MAX,
  STAT_EVADE_PER_POINT,
  STAT_HP_PER_POINT,
  STAT_MP_PER_POINT,
  STAT_POINTS_PER_LEVEL,
  STAT_POWER_PER_POINT,
  STAT_RESET_GOLD_PER_LEVEL,
  STAT_SPEED_MAX,
  STAT_SPEED_PER_POINT,
} from "./statConstants.js";
import type { JobId } from "./save.js";

/** 5つのステータス（str 筋力・dex 器用・agi 敏捷・int 知力・vit 体力） */
export type StatId = "str" | "dex" | "agi" | "int" | "vit";
export const STAT_IDS: readonly StatId[] = ["str", "dex", "agi", "int", "vit"];
export const STAT_NAMES: Record<StatId, string> = { str: "筋力", dex: "器用", agi: "敏捷", int: "知力", vit: "体力" };

/** 職業1つぶんの、振ったポイント */
export type StatSave = Record<StatId, number>;

export const emptyStats = (): StatSave => ({ str: 0, dex: 0, agi: 0, int: 0, vit: 0 });
export const copyStats = (s: StatSave): StatSave => ({ ...s });

/** そのレベルまでにもらえるポイントの合計（Lv1 は 0。Lv2 から1レベルごとに STAT_POINTS_PER_LEVEL） */
export function statPoints(level: number): number {
  const lv = Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
  return (lv - 1) * STAT_POINTS_PER_LEVEL;
}

export function statPointsSpent(s: StatSave): number {
  return STAT_IDS.reduce((sum, id) => sum + s[id], 0);
}

/** まだ振っていないポイント */
export function statPointsLeft(level: number, s: StatSave): number {
  return Math.max(0, statPoints(level) - statPointsSpent(s));
}

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

/** 保存されていたものを読む（形がおかしい・レベルのポイントより多く振っているときは、振っていない状態にする） */
export function readStats(level: number, v: unknown): StatSave {
  if (typeof v !== "object" || v === null) return emptyStats();
  const o = v as Record<string, unknown>;
  const s = emptyStats();
  for (const id of STAT_IDS) {
    const n = o[id] ?? 0;
    if (!isCount(n)) return emptyStats();
    s[id] = n;
  }
  return statPointsSpent(s) <= statPoints(level) ? s : emptyStats();
}

/** ポイントを振れなかった理由（invalid：形がおかしい・何も振っていない／points：ポイントが足りない） */
export type StatAllocFailReason = "invalid" | "points";

/**
 * ポイントを振る（add はステータスごとに足す数）。振れたら s を書き換えて null、だめなら理由を返す（s はそのまま）
 */
export function allocateStats(level: number, s: StatSave, add: unknown): StatAllocFailReason | null {
  if (typeof add !== "object" || add === null || Array.isArray(add)) return "invalid";
  const o = add as Record<string, unknown>;
  if (Object.keys(o).some((k) => !STAT_IDS.includes(k as StatId))) return "invalid";
  let total = 0;
  for (const id of STAT_IDS) {
    const n = o[id] ?? 0;
    if (!isCount(n)) return "invalid";
    total += n;
  }
  if (total === 0) return "invalid";
  if (total > statPointsLeft(level, s)) return "points";
  for (const id of STAT_IDS) s[id] += (o[id] as number | undefined) ?? 0;
  return null;
}

/** ステータスの振り直しの値段（今のレベル × 決まった額。スキルと同じ） */
export function statResetCost(level: number): number {
  return level * STAT_RESET_GOLD_PER_LEVEL;
}

/** おすすめ振りの割合（職業ごと） */
export const STAT_RECOMMEND: Record<JobId, Partial<StatSave>> = {
  swordsman: { str: 5, vit: 4, int: 1 },
  gladiator: { str: 7, vit: 2, agi: 1 },
  thief: { str: 5, agi: 4, dex: 1 },
  hunter: { dex: 7, agi: 2, vit: 1 },
  mage: { int: 7, vit: 3 },
  cleric: { int: 6, vit: 3, agi: 1 },
};

/**
 * おすすめ振り：残りのポイントを、職業の割合に近づくように1つずつ振ったときに足す数。
 * 割合の目標から一番足りないステータスへ順に振る（同じなら STAT_IDS の順）
 */
export function recommendedStats(job: JobId, level: number, s: StatSave): StatSave {
  const weights = STAT_RECOMMEND[job];
  const sum = STAT_IDS.reduce((t, id) => t + (weights[id] ?? 0), 0);
  const now = copyStats(s);
  const add = emptyStats();
  let left = statPointsLeft(level, s);
  while (left > 0) {
    const total = statPointsSpent(now) + 1;
    let best: StatId = STAT_IDS[0]!;
    let bestGap = -Infinity;
    for (const id of STAT_IDS) {
      const w = weights[id] ?? 0;
      if (w <= 0) continue;
      const gap = (total * w) / sum - now[id];
      if (gap > bestGap) {
        bestGap = gap;
        best = id;
      }
    }
    now[best]++;
    add[best]++;
    left--;
  }
  return add;
}

// ---- 効果 ----

/** 攻撃の種類（近接は筋力、弓は器用、魔法・演奏・回復は知力で強くなる） */
export type StatAttackKind = "melee" | "bow" | "magic";

export function jobAttackKind(job: JobId): StatAttackKind {
  if (job === "hunter") return "bow";
  if (job === "mage" || job === "cleric") return "magic";
  return "melee";
}

const KIND_STAT: Record<StatAttackKind, StatId> = { melee: "str", bow: "dex", magic: "int" };

/**
 * 攻撃（と回復）の威力にかける倍率。magicSword なら、剣士の魔法剣の技として筋力と知力の大きい方を使う
 */
export function statPowerMult(job: JobId, s: StatSave, magicSword = false): number {
  const points = magicSword ? Math.max(s.str, s.int) : s[KIND_STAT[jobAttackKind(job)]];
  return 1 + STAT_POWER_PER_POINT * points;
}

/** 会心率（0〜STAT_CRIT_MAX） */
export function statCritChance(s: StatSave): number {
  return Math.min(STAT_CRIT_MAX, s.dex * STAT_CRIT_PER_POINT);
}

/** 敵の攻撃を避ける率（0〜STAT_EVADE_MAX） */
export function statEvadeChance(s: StatSave): number {
  return Math.min(STAT_EVADE_MAX, s.agi * STAT_EVADE_PER_POINT);
}

/** 通常攻撃の速さが上がる割合（0〜STAT_SPEED_MAX） */
export function statAttackSpeed(s: StatSave): number {
  return Math.min(STAT_SPEED_MAX, s.agi * STAT_SPEED_PER_POINT);
}

/** 通常攻撃の待ち時間にかける倍率（速さが 25% 上がると 1/1.25） */
export function statAttackCooldownMult(s: StatSave): number {
  return 1 / (1 + statAttackSpeed(s));
}

/** 最大 HP にかける倍率 */
export function statMaxHpMult(s: StatSave): number {
  return 1 + s.vit * STAT_HP_PER_POINT;
}

/** 防御にかける倍率 */
export function statDefenseMult(s: StatSave): number {
  return 1 + s.vit * STAT_DEFENSE_PER_POINT;
}

/** 増える最大 MP */
export function statBonusMp(s: StatSave): number {
  return s.int * STAT_MP_PER_POINT;
}
