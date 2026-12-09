// 料理（生産）のレシピ・火加減のミニゲームの成績・料理の効果（E7）。
// 品質の決まり方は鍛冶と同じ（craft.ts の craftQuality）。品質を決めて作るのは server

import { CRAFT_MAX_BATCH, CRAFT_SCORE_MAX, CRAFT_TIME_SLACK_SEC, craftExp, craftMaterials, type CraftFailReason } from "./craft.js";
import type { CombatStats } from "./combat.js";
import { DISH_MAX_STAR, isDishId, type DishId } from "./dish.js";
import type { ItemId } from "./items.js";

/** 料理の効き目の種類 */
export type BuffKind = "attack" | "defense" | "maxHp" | "regen" | "evade" | "maxMp" | "crit" | "magic";

export interface DishDef {
  id: DishId;
  /** 料理の名前は dish.ts の DISH_NAMES */
  name: string;
  /** 効き目と、★1のときの強さ・★が1つ上がるごとに増える強さ（割合。evade・crit は足される率、maxMp は最大 MP の増える割合、magic は魔法・回復の威力の増える割合。regen は回復が速くなる倍率の増え分） */
  kind: BuffKind;
  base: number;
  perStar: number;
  /** 効き目の説明（「攻撃力」など） */
  label: string;
  materials: ReadonlyArray<{ item: ItemId; count: number }>;
  /** 合図の回数（食材を入れる回数。3〜5） */
  cues: number;
  /** 1個作ったときの、生産の経験値のもと */
  exp: number;
  /** 作るのに要る料理のレベル */
  minLevel: number;
  /** true なら最初から使える。false ならレシピ書を覚えるまで見えない */
  starter: boolean;
}

export const DISH_DEFS: Record<DishId, DishDef> = {
  meat_skewer: {
    id: "meat_skewer", name: "ワイルドミートのグリル", kind: "attack", base: 0.1, perStar: 0.03, label: "攻撃力",
    materials: [{ item: "beast_meat", count: 2 }, { item: "rock_salt", count: 1 }],
    cues: 3, exp: 10, minLevel: 1, starter: true,
  },
  fish_soup: {
    id: "fish_soup", name: "シルバーミノーのスープ", kind: "defense", base: 0.1, perStar: 0.03, label: "防御力",
    materials: [{ item: "fish_small", count: 2 }, { item: "herb", count: 1 }, { item: "rock_salt", count: 1 }],
    cues: 3, exp: 12, minLevel: 1, starter: true,
  },
  boar_stew: {
    id: "boar_stew", name: "ボアミートのシチュー", kind: "maxHp", base: 0.12, perStar: 0.03, label: "最大HP",
    materials: [{ item: "boar_meat", count: 2 }, { item: "orchard_fruit", count: 1 }, { item: "herb", count: 1 }],
    cues: 4, exp: 20, minLevel: 2, starter: true,
  },
  shell_porridge: {
    id: "shell_porridge", name: "シーフードリゾット", kind: "regen", base: 1, perStar: 0.5, label: "戦っていないときの回復の速さ",
    materials: [{ item: "fish_big", count: 1 }, { item: "tide_shell", count: 2 }, { item: "rock_salt", count: 1 }],
    cues: 5, exp: 30, minLevel: 3, starter: true,
  },
  // 風の欠片20個のごほうび（冒険者ギルドの受付からレシピ書をもらうと使える。H7）
  wind_salad: {
    id: "wind_salad", name: "翠風のハーブサラダ", kind: "attack", base: 0.14, perStar: 0.035, label: "攻撃力",
    materials: [{ item: "herb", count: 2 }, { item: "orchard_fruit", count: 2 }, { item: "rock_salt", count: 1 }],
    cues: 4, exp: 24, minLevel: 2, starter: false,
  },
  // 第10段階 I3：新しい4つ。最初の2つは最初から作れる。あとの2つは湖畔の村・森の村の店のレシピ書（recipeBooks.ts）
  frog_fritter: {
    id: "frog_fritter", name: "フロッグレッグのフリット", kind: "evade", base: 0.04, perStar: 0.01, label: "避ける率",
    materials: [{ item: "frog_leg", count: 2 }, { item: "herb", count: 1 }, { item: "rock_salt", count: 1 }],
    cues: 3, exp: 14, minLevel: 1, starter: true,
  },
  apple_tart: {
    id: "apple_tart", name: "ルビーアップルのタルト", kind: "magic", base: 0.1, perStar: 0.03, label: "魔法・演奏・回復の威力",
    materials: [{ item: "orchard_fruit", count: 3 }, { item: "herb", count: 1 }],
    cues: 4, exp: 18, minLevel: 2, starter: true,
  },
  moss_soup: {
    id: "moss_soup", name: "ヒカリゴケの薬膳スープ", kind: "maxMp", base: 0.15, perStar: 0.04, label: "最大MP",
    materials: [{ item: "glow_moss", count: 1 }, { item: "fish_small", count: 2 }, { item: "rock_salt", count: 1 }],
    cues: 4, exp: 22, minLevel: 2, starter: false,
  },
  trout_meuniere: {
    id: "trout_meuniere", name: "レイクトラウトのムニエル", kind: "crit", base: 0.04, perStar: 0.01, label: "会心率",
    materials: [{ item: "fish_big", count: 1 }, { item: "herb", count: 1 }, { item: "rock_salt", count: 1 }],
    cues: 4, exp: 26, minLevel: 3, starter: false,
  },
};

/** そのレシピが使える（見える）か（鍛冶と同じく、最初から使えるか、レシピ書を覚えたもの） */
export function isDishKnown(id: string, learned: readonly string[]): boolean {
  return isDishId(id) && (DISH_DEFS[id].starter || learned.includes(id));
}

// ---- 火加減のミニゲームの数値 ----

/** 始めてから最初の合図までと、合図と合図のあいだの時間（秒） */
export const COOK_READY_SEC = 1.5;
export const COOK_GAP_SEC = 2.2;
/** 合図が出てから、食材を入れられる時間（秒） */
export const COOK_CUE_WINDOW_SEC = 0.9;
/** 火力ゲージ（0〜1）。長押しで上がり、離すと下がる（1秒あたり）。始まりの火力 */
export const COOK_GAUGE_RISE = 0.55;
export const COOK_GAUGE_FALL = 0.4;
export const COOK_GAUGE_START = 0.3;
/** 適正の範囲の真ん中と、満点になる幅の半分。ここから COOK_GAUGE_SPREAD 離れると 0 点 */
export const COOK_ZONE_CENTER = 0.6;
export const COOK_ZONE_HALF = 0.08;
export const COOK_GAUGE_SPREAD = 0.4;
/** 始めてからこの時間（秒）が過ぎたら、成績は受け付けない */
export const COOK_SESSION_MAX_SEC = 60;
/** 一度に作れる最大の数（鍛冶と同じ） */
export const COOK_MAX_BATCH_LIMIT = CRAFT_MAX_BATCH;

/** 合図で食材を入れたときの火力から、点数（整数 0〜満点）。入れ損ねたとき（null）は 0 点 */
export function cookCueScore(gauge: number | null): number {
  if (gauge === null || !Number.isFinite(gauge)) return 0;
  const err = Math.abs(gauge - COOK_ZONE_CENTER);
  if (err <= COOK_ZONE_HALF) return CRAFT_SCORE_MAX;
  if (err >= COOK_GAUGE_SPREAD) return 0;
  return Math.round(CRAFT_SCORE_MAX * (1 - (err - COOK_ZONE_HALF) / (COOK_GAUGE_SPREAD - COOK_ZONE_HALF)));
}

/** i 番目（0 から）の合図が出る時刻（始めてからの秒） */
export function cookCueAt(i: number): number {
  return COOK_READY_SEC + i * COOK_GAP_SEC;
}

/** この成績を出すのに、始めてからかかるはずの最短の時間（秒。最後の合図が出るまで。通信のゆれは引いてある） */
export function minCookSec(cues: number): number {
  return Math.max(0, cookCueAt(cues - 1) - CRAFT_TIME_SLACK_SEC);
}

// ---- 料理の効き目 ----

/** 料理を食べると、効き目が続く時間（秒。ログアウト中は減らない） */
export const COOK_BUFF_SEC = 600;

/** 効いている料理（同時に1つだけ）。残り時間は秒 */
export interface BuffSave {
  dish: DishId;
  quality: number;
  left: number;
}

/** 料理の効き目の強さ（割合。攻撃・防御・最大HP は増える割合、regen は回復が速くなる倍率の増え分） */
export function dishPower(dish: DishId, quality: number): number {
  const d = DISH_DEFS[dish];
  return d.base + d.perStar * (Math.min(DISH_MAX_STAR, Math.max(1, quality)) - 1);
}

/** 強さに料理の効き目（攻撃・防御・最大HP）を足す。効き目がなければそのまま */
export function withBuff(stats: CombatStats, buff: BuffSave | null): CombatStats {
  if (!buff || buff.left <= 0) return stats;
  const p = dishPower(buff.dish, buff.quality);
  switch (DISH_DEFS[buff.dish].kind) {
    case "attack": return { ...stats, attack: Math.round(stats.attack * (1 + p)) };
    case "defense": return { ...stats, defense: Math.round(stats.defense * (1 + p)) };
    case "maxHp": return { ...stats, maxHp: Math.round(stats.maxHp * (1 + p)) };
    default: return stats;
  }
}

/** 戦っていないときの HP の回復の速さにかける倍率（回復の料理が効いていなければ 1） */
export function buffRegenMult(buff: BuffSave | null): number {
  if (!buff || buff.left <= 0 || DISH_DEFS[buff.dish].kind !== "regen") return 1;
  return 1 + dishPower(buff.dish, buff.quality);
}

/** 効いている料理が足す、敵の攻撃を避ける率・会心率（なければ 0） */
export function buffEvade(buff: BuffSave | null): number {
  return buff && buff.left > 0 && DISH_DEFS[buff.dish].kind === "evade" ? dishPower(buff.dish, buff.quality) : 0;
}
export function buffCrit(buff: BuffSave | null): number {
  return buff && buff.left > 0 && DISH_DEFS[buff.dish].kind === "crit" ? dishPower(buff.dish, buff.quality) : 0;
}

/** 最大 MP にかける倍率（最大 MP の料理が効いていなければ 1） */
export function buffMaxMpMult(buff: BuffSave | null): number {
  return buff && buff.left > 0 && DISH_DEFS[buff.dish].kind === "maxMp" ? 1 + dishPower(buff.dish, buff.quality) : 1;
}

/** 魔法・演奏・回復の威力にかける倍率（その料理が効いていなければ 1） */
export function buffMagicMult(buff: BuffSave | null): number {
  return buff && buff.left > 0 && DISH_DEFS[buff.dish].kind === "magic" ? 1 + dishPower(buff.dish, buff.quality) : 1;
}

/** 効き目の説明（例「攻撃力 +16%」「回復の速さ ×2.5」） */
export function buffText(dish: DishId, quality: number): string {
  const d = DISH_DEFS[dish];
  const p = dishPower(dish, quality);
  return d.kind === "regen" ? `${d.label} ×${1 + p}` : `${d.label} +${Math.round(p * 100)}%`;
}

/** 材料・経験値の計算は鍛冶と同じ */
export const cookMaterials = (def: DishDef, count: number) => craftMaterials(def, count);
export const cookExp = (def: DishDef, count: number, quality: number) => craftExp(def, count, quality);

// ---- やりとりの結果 ----

export type CookStartOutcome = { ok: true; recipe: DishId; count: number; cues: number } | { ok: false; reason: CraftFailReason };

export type CookFinishOutcome =
  | {
      ok: true;
      recipe: DishId;
      count: number;
      quality: number;
      raw: number;
      capped: boolean;
      exp: number;
      level: number;
      levelUps: number;
    }
  | { ok: false; reason: CraftFailReason };
