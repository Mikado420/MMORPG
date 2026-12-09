// 効果音の設定（音量・長さ・高さ）。数値はここにまとめる
import type { EnemySoundId, JobId, SkillSoundId } from "@mmorpg/shared";
import type { WorldSoundId } from "./soundsWorld";

/** 音の種類（L1：画面・攻撃・受ける・育成・拾う。L2：スキル・敵・生産・世界） */
export type SoundId =
  | SkillSoundId
  | EnemySoundId
  | WorldSoundId
  | "bossAlert"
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
  heal: 250,
  charge: 80,
  craftHit: 80,
  cookSizzle: 150,
  brewBubble: 80,
  plank: 280,
  bossAlert: 1500,
  enemySlime: 150,
  enemyBeast: 200,
  enemyGoblin: 200,
  enemyWing: 200,
  enemyBone: 200,
  enemyDragon: 800,
  enemyGolem: 250,
  enemyPlant: 200,
  enemySpirit: 250,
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
  heal: 0.5,
  charge: 0.4,
  craftHit: 0.6,
  cookSizzle: 0.4,
  brewBubble: 0.5,
  plank: 0.4,
  bossAlert: 0.8,
  enemyDragon: 0.8,
  enemyGolem: 0.7,
  skillSlash: 0.6,
  skillThrust: 0.55,
  skillJump: 0.6,
  skillFire: 0.6,
  skillEarth: 0.7,
  skillShot: 0.55,
  skillSong: 0.45,
  skillHeal: 0.45,
  skillLight: 0.45,
  skillSummon: 0.5,
};

/** 自分以外が出した音（ほかの人が当てた攻撃など）にかける倍率 */
export const OTHERS_LEVEL = 0.5;
/** 音の高さのばらつきをなくす音（上がる音の並びなど、音程が大事なもの） */
export const NO_JITTER: readonly SoundId[] = ["levelUp", "shard", "allocate"];

/** 吊り橋の板の音を鳴らす、歩いた距離の間隔（m） */
export const BRIDGE_STEP_M = 1.3;
