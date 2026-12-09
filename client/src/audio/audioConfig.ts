// 効果音の設定（音量・長さ・高さ）。数値はここにまとめる
import type { JobId } from "@mmorpg/shared";

/** 音の種類（L1：画面・自分の攻撃・自分が受ける・育成・拾う） */
export type SoundId =
  | "click" | "menuOpen" | "menuClose" | "tab" | "buy" | "sell" | "deny" | "notice"
  | "swingSword" | "swingGreat" | "swingDual" | "bowShot" | "swingStaff" | "harp"
  | "hit" | "hitHeavy" | "crit"
  | "hurt" | "dodge" | "poison" | "down" | "revive"
  | "levelUp" | "allocate" | "equip"
  | "coin" | "material" | "chest" | "shard";

/** 通常攻撃の音（職業ごと。剣・大剣・双剣・弓・杖・竪琴） */
export const ATTACK_SOUND: Record<JobId, SoundId> = {
  swordsman: "swingSword",
  gladiator: "swingGreat",
  thief: "swingDual",
  hunter: "bowShot",
  mage: "swingStaff",
  cleric: "harp",
};

/** 音ごとの、続けて鳴らすときの最短の間隔（ミリ秒）。書いていない音は AUDIO_RULES.defaultGapMs */
export const SOUND_GAP_MS: Partial<Record<SoundId, number>> = {
  click: 40,
  hit: 70,
  hitHeavy: 90,
  crit: 90,
  hurt: 120,
  poison: 600,
  coin: 150,
  material: 150,
  notice: 200,
};

/** 音ごとの基本の音量（0〜1）。全体・効果音の音量にこれがかかる */
export const SOUND_LEVEL: Partial<Record<SoundId, number>> = {
  click: 0.5,
  swingSword: 0.5,
  swingGreat: 0.55,
  swingDual: 0.45,
  bowShot: 0.55,
  swingStaff: 0.45,
  harp: 0.45,
  hit: 0.8,
  hitHeavy: 0.95,
  hurt: 0.8,
  poison: 0.4,
  shard: 0.14,
  coin: 0.5,
  material: 0.5,
};

/** 自分以外が出した音（ほかの人が当てた攻撃など）にかける倍率 */
export const OTHERS_LEVEL = 0.5;
/** 音の高さのばらつきをなくす音（上がる音の並びなど、音程が大事なもの） */
export const NO_JITTER: readonly SoundId[] = ["levelUp", "shard", "allocate"];
