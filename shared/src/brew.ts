// 調合（生産）のレシピ・色合わせのミニゲームの成績（E8）。品質の決まり方は鍛冶・料理と同じ（craft.ts の craftQuality）。
// ミニゲーム：材料を1つずつ入れるたびに、鍋の色が端から端へ変わっていく。目標の色になった瞬間に止める。品質を決めるのは server

import { CRAFT_MAX_BATCH, CRAFT_SCORE_MAX, CRAFT_TIME_SLACK_SEC, craftExp, craftMaterials, type CraftFailReason } from "./craft.js";
import type { ItemId } from "./items.js";
import { isPotionId, type PotionId } from "./potion.js";

export interface BrewDef {
  id: PotionId;
  materials: ReadonlyArray<{ item: ItemId; count: number }>;
  /** 材料を入れる回数＝色を止める回数（3〜5） */
  stages: number;
  /** 各回の目標の色の位置（0〜1。色の帯の左端が 0）。stages 個 */
  targets: readonly number[];
  /** 1個作ったときの、生産の経験値のもと */
  exp: number;
  /** 作るのに要る調合のレベル */
  minLevel: number;
  /** true なら最初から使える。false ならレシピ書を覚えるまで見えない */
  starter: boolean;
}

export const BREW_DEFS: Record<PotionId, BrewDef> = {
  potion: {
    id: "potion", materials: [{ item: "herb", count: 3 }],
    stages: 3, targets: [0.3, 0.7, 0.5], exp: 8, minLevel: 1, starter: true,
  },
  antidote: {
    id: "antidote", materials: [{ item: "herb", count: 2 }, { item: "poison_spore", count: 1 }],
    stages: 3, targets: [0.6, 0.25, 0.8], exp: 10, minLevel: 1, starter: true,
  },
  mp_potion: {
    id: "mp_potion", materials: [{ item: "herb", count: 1 }, { item: "glow_moss", count: 2 }],
    stages: 4, targets: [0.2, 0.75, 0.4, 0.65], exp: 16, minLevel: 2, starter: true,
  },
  hi_potion: {
    id: "hi_potion", materials: [{ item: "herb", count: 3 }, { item: "sanctuary_flower", count: 1 }],
    stages: 5, targets: [0.5, 0.2, 0.8, 0.35, 0.65], exp: 30, minLevel: 3, starter: true,
  },
  // 第10段階 I3：どちらも森の村の薬草屋のレシピ書（recipeBooks.ts）で覚える
  hi_mp_potion: {
    id: "hi_mp_potion", materials: [{ item: "glow_moss", count: 2 }, { item: "crystal_shard", count: 1 }],
    stages: 4, targets: [0.35, 0.8, 0.25, 0.6], exp: 24, minLevel: 3, starter: false,
  },
  panacea: {
    id: "panacea", materials: [{ item: "fairy_dust", count: 1 }, { item: "herb", count: 2 }],
    stages: 4, targets: [0.7, 0.3, 0.55, 0.85], exp: 22, minLevel: 2, starter: false,
  },
};

/** そのレシピが使える（見える）か（鍛冶・料理と同じく、最初から使えるか、レシピ書を覚えたもの） */
export function isBrewKnown(id: string, learned: readonly string[]): boolean {
  return isPotionId(id) && (BREW_DEFS[id].starter || learned.includes(id));
}

// ---- 色合わせのミニゲームの数値 ----

/** 始めてから最初の材料を入れるまでと、材料と材料のあいだの時間（秒） */
export const BREW_READY_SEC = 1.5;
export const BREW_GAP_SEC = 3;
/** 材料を入れてから、色が端から端まで変わる時間（秒）。この間に止める */
export const BREW_SWEEP_SEC = 2.2;
/** 満点になる幅の半分と、ここまで離れると 0 点になる幅（色の帯の長さを 1 としたとき） */
export const BREW_ZONE_HALF = 0.04;
export const BREW_SPREAD = 0.3;
/** 始めてからこの時間（秒）が過ぎたら、成績は受け付けない */
export const BREW_SESSION_MAX_SEC = 60;
/** 一度に作れる最大の数（鍛冶・料理と同じ） */
export const BREW_MAX_BATCH_LIMIT = CRAFT_MAX_BATCH;

/** 止めた位置（0〜1）と目標の位置から、点数（整数 0〜満点）。止め損ねたとき（null）は 0 点 */
export function brewStopScore(pos: number | null, target: number): number {
  if (pos === null || !Number.isFinite(pos)) return 0;
  const err = Math.abs(pos - target);
  if (err <= BREW_ZONE_HALF) return CRAFT_SCORE_MAX;
  if (err >= BREW_SPREAD) return 0;
  return Math.round(CRAFT_SCORE_MAX * (1 - (err - BREW_ZONE_HALF) / (BREW_SPREAD - BREW_ZONE_HALF)));
}

/** i 番目（0 から）の材料を入れる時刻（始めてからの秒） */
export function brewStageAt(i: number): number {
  return BREW_READY_SEC + i * BREW_GAP_SEC;
}

/** この成績を出すのに、始めてからかかるはずの最短の時間（秒。最後の材料を入れるまで。通信のゆれは引いてある） */
export function minBrewSec(stages: number): number {
  return Math.max(0, brewStageAt(stages - 1) - CRAFT_TIME_SLACK_SEC);
}

/** 材料・経験値の計算は鍛冶と同じ */
export const brewMaterials = (def: BrewDef, count: number) => craftMaterials(def, count);
export const brewExp = (def: BrewDef, count: number, quality: number) => craftExp(def, count, quality);

// ---- やりとりの結果 ----

export type BrewStartOutcome = { ok: true; recipe: PotionId; count: number; stages: number } | { ok: false; reason: CraftFailReason };

export type BrewFinishOutcome =
  | {
      ok: true;
      recipe: PotionId;
      count: number;
      quality: number;
      raw: number;
      capped: boolean;
      exp: number;
      level: number;
      levelUps: number;
    }
  | { ok: false; reason: CraftFailReason };
