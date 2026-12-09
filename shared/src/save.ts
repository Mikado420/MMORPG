// プレイヤーの記録（server の保存領域に入れる形）と、古い形からの読み替え。
// 書き換えるのは server だけ。形を変えるときは SAVE_VERSION を上げ、migrateSave に読み替えを足す。
// 版11（第9段階のステータス）で、それより古い版は読み替えずに捨てる（新しいキャラとして始める）

import {
  EQUIP_MAX_PLUS,
  EQUIP_MAX_QUALITY,
  MAX_LEVEL,
  PLAYER_NAME_MAX,
  PLAYER_NAME_PREFIX,
  SAVE_TOKEN_BYTES,
} from "./constants.js";
import { isRecipeId, type RecipeId } from "./craft.js";
import { COOK_BUFF_SEC, type BuffSave } from "./cook.js";
import { DISH_MAX_STAR, isDishId } from "./dish.js";
import { isPotionId } from "./potion.js";
import { DUNGEON_IDS, isDungeonId, type DungeonId } from "./dungeons.js";
import {
  EQUIP_DEFS,
  EQUIP_SLOTS,
  MAX_GEAR_BAG,
  adaptEquipmentToJob,
  isEquipId,
  starterEquipment,
  type EquipId,
} from "./equipment.js";
import { SHARD_REWARDS, WIND_SHARDS, isShardId } from "./windShards.js";
import { MAP_FOUND_MAX, isFindableId, MAP_PLACES } from "./mapPlaces.js";
import { ITEM_IDS, MAX_ITEM_STACK, isItemId, type InventoryEntry } from "./items.js";
import { POIS, poiById, poiRespawnSec } from "./poi.js";
import { MAX_GOLD } from "./shop.js";
import { HOME_STELE, STELE_IDS, isSteleId, type SteleId } from "./steles.js";
import { emptyJobSkills, readJobSkills, type JobSkillSave } from "./skillTree.js";
import { emptyStats, readStats, type StatSave } from "./stats.js";

/** 今の保存データの版 */
export const SAVE_VERSION = 11;

/** これより古い版の保存データは読み替えず、新しいキャラとして始める（第9段階で全部捨てた） */
export const SAVE_MIN_VERSION = 11;

/** 職業（剣士・魔道士のあと、E1 で4つ増えた。古い保存データには新しい職業がないので、Lv1 で始める） */
export type JobId = "swordsman" | "mage" | "gladiator" | "thief" | "hunter" | "cleric";
export const JOB_IDS: readonly JobId[] = ["swordsman", "mage", "gladiator", "thief", "hunter", "cleric"];

/** 生産の種類（鍛冶は B5 で使う） */
export type CraftId = "smithing" | "cooking" | "brewing";
export const CRAFT_IDS: readonly CraftId[] = ["smithing", "cooking", "brewing"];

/** 装備の枠 */
export type EquipSlot = "weapon" | "armor";

/** レベルと、今のレベルでたまっている経験値（職業・生産ごと） */
export interface LevelSave {
  level: number;
  exp: number;
}

/** 装備1つぶん（種類は shared/equipment.ts の EquipId） */
export interface EquipSave {
  /** 装備の種類 */
  id: string;
  /** 品質（★1〜5） */
  quality: number;
  /** 強化の段階（0 から） */
  plus: number;
}

/** プレイヤー1人ぶんの記録（版11） */
export interface PlayerSave {
  version: typeof SAVE_VERSION;
  name: string;
  /** 今の職業 */
  job: JobId;
  jobs: Record<JobId, LevelSave>;
  items: InventoryEntry[];
  /** 着けている装備 */
  equipment: Record<EquipSlot, EquipSave | null>;
  /** 外した装備を入れておく袋（MAX_GEAR_BAG まで） */
  gear: EquipSave[];
  /** 装備の強化に続けて失敗した回数（成功すると 0 に戻る。救済の確率に使う） */
  enhanceFails: number;
  crafts: Record<CraftId, LevelSave>;
  /** レシピ書で覚えたレシピ（最初から使えるレシピは入れない。版3 から） */
  recipes: string[];
  /** 触れた転移の石碑（王都の石碑は必ず入る。版4 から） */
  steles: SteleId[];
  /** ゴールド（版5 から） */
  gold: number;
  /** 開けた宝箱の id（版5 から。二度と出ない） */
  chests: string[];
  /** 採取・採掘・釣り・祈りが、また使えるようになる時刻（ミリ秒。場所の id ごと。版5 から） */
  cooldowns: Record<string, number>;
  /** 中ボス・大ボスを倒したダンジョン（D1 ゴブリンロード・D2 番人・D3 マッシドキングは版6 から。守護神の聖域の結界に使う。D4 大樹の守護神は同じ版のまま足した。前の server は知らない番号を読み飛ばす） */
  bosses: DungeonId[];
  /** 効いている料理（同時に1つ。なければ null。古い保存データにはない） */
  buff: BuffSave | null;
  /** 職業ごとのスキルの育て方（版7 から。版6 までの人は、今あった技をレベルに見合うポイントで覚えている） */
  skills: Record<JobId, JobSkillSave>;
  /** 見つけた場所の id（大きな地図に名前が出る。shared/mapPlaces.ts。版8 から。古い保存データは空から始まる） */
  found: string[];
  /** 拾った風の欠片の id（shared/windShards.ts。二度と出ない。版9 から。古い保存データは空から始まる） */
  shards: string[];
  /** もらった風の欠片のごほうび（10・20・30。1回だけ。版9 から） */
  shardRewards: number[];
  /** 古い石の環の石柱を、正しい順に触れ終えたか（地下への階段が開いている。shared/plainsSites.ts。版10 から。古い保存データは false から始まる） */
  ringSolved: boolean;
  /** 職業ごとのステータスの振り方（版11 から） */
  stats: Record<JobId, StatSave>;
}

/** 合言葉の形（base64url の文字だけ。長さは決まっている） */
const TOKEN_PATTERN = new RegExp(`^[A-Za-z0-9_-]{${Math.ceil((SAVE_TOKEN_BYTES * 4) / 3)}}$`);

export function isSaveToken(v: unknown): v is string {
  return typeof v === "string" && TOKEN_PATTERN.test(v);
}

/**
 * 名前を確かめて整える（前後の空白を除く）。使えない名前なら null。
 * 1〜PLAYER_NAME_MAX 文字。改行などの見えない文字は使えない
 */
export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim();
  const len = [...name].length;
  if (len < 1 || len > PLAYER_NAME_MAX) return null;
  if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name)) return null;
  return name;
}

/** はじめての人の名前（「冒険者」＋4桁の数字） */
export function defaultName(rng: () => number = Math.random): string {
  const n = Math.floor(rng() * 10000);
  return `${PLAYER_NAME_PREFIX}${String(n).padStart(4, "0")}`;
}

/** はじめての人の記録 */
export function newPlayerSave(name: string): PlayerSave {
  return {
    version: SAVE_VERSION,
    name,
    job: "swordsman",
    jobs: Object.fromEntries(JOB_IDS.map((j) => [j, { level: 1, exp: 0 }])) as Record<JobId, LevelSave>,
    items: [],
    equipment: starterEquipment(),
    gear: [],
    enhanceFails: 0,
    crafts: { smithing: { level: 1, exp: 0 }, cooking: { level: 1, exp: 0 }, brewing: { level: 1, exp: 0 } },
    buff: null,
    skills: Object.fromEntries(JOB_IDS.map((j) => [j, emptyJobSkills()])) as Record<JobId, JobSkillSave>,
    recipes: [],
    steles: [HOME_STELE],
    gold: 0,
    chests: [],
    cooldowns: {},
    bosses: [],
    found: [],
    shards: [],
    shardRewards: [],
    ringSolved: false,
    stats: Object.fromEntries(JOB_IDS.map((j) => [j, emptyStats()])) as Record<JobId, StatSave>,
  };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** 版11 を読む（足りないもの・おかしなものは、はじめの値にする。装備は外していてもよい。職業に合わない装備は袋へ移す） */
function fromCurrent(data: Obj, fallbackName: string): PlayerSave {
  const save = newPlayerSave(sanitizeName(data.name) ?? fallbackName);
  if (JOB_IDS.includes(data.job as JobId)) save.job = data.job as JobId;
  const jobs = isObj(data.jobs) ? data.jobs : {};
  for (const job of JOB_IDS) save.jobs[job] = readLevel(jobs[job]);
  save.items = readItems(data.items);
  const eq = isObj(data.equipment) ? data.equipment : {};
  const gear = Array.isArray(data.gear)
    ? data.gear.map((g) => readEquip(g)).filter((g): g is EquipSave => g !== null).slice(0, MAX_GEAR_BAG)
    : [];
  // 枠に合わない装備（武器の枠の防具など）は、捨てずに袋へ移す
  const equipment: Record<EquipSlot, EquipSave | null> = { weapon: null, armor: null };
  for (const slot of EQUIP_SLOTS) {
    const e = readEquip(eq[slot]);
    if (!e) continue;
    if (EQUIP_DEFS[e.id as EquipId].slot === slot) equipment[slot] = e;
    else gear.push(e);
  }
  // 今の職業に合わない装備（剣を持った魔道士など）は、外して袋に入れ、袋にあるその職業の装備を着ける
  // （なければ最初の武器）。外していた枠は、外したままにする。袋はあふれてもよい（捨てない）
  const adapted = adaptEquipmentToJob(save.job, equipment, gear, false, Infinity)!;
  save.equipment = adapted.equipment;
  save.gear = adapted.gear;
  save.enhanceFails = toInt(data.enhanceFails, 0, 1000, 0);
  const crafts = isObj(data.crafts) ? data.crafts : {};
  for (const craft of CRAFT_IDS) save.crafts[craft] = readLevel(crafts[craft]);
  save.recipes = Array.isArray(data.recipes) ? [...new Set(data.recipes.filter((r) => isRecipeId(r) || isDishId(r) || isPotionId(r)))] : [];
  const steles = new Set<SteleId>(Array.isArray(data.steles) ? data.steles.filter(isSteleId) : []);
  steles.add(HOME_STELE);
  save.steles = STELE_IDS.filter((id) => steles.has(id));
  save.gold = toInt(data.gold, 0, MAX_GOLD, 0);
  const chestIds = new Set(Array.isArray(data.chests) ? data.chests.filter((c) => poiById(c)?.kind === "chest") : []);
  save.chests = POIS.filter((p) => chestIds.has(p.id)).map((p) => p.id);
  const cd = isObj(data.cooldowns) ? data.cooldowns : {};
  for (const p of POIS) {
    const at = cd[p.id];
    if (poiRespawnSec(p) > 0 && typeof at === "number" && Number.isFinite(at) && at > 0) save.cooldowns[p.id] = Math.floor(at);
  }
  const bosses = new Set(Array.isArray(data.bosses) ? data.bosses.filter(isDungeonId) : []);
  save.bosses = DUNGEON_IDS.filter((d) => bosses.has(d));
  save.buff = readBuff(data.buff);
  const skills = isObj(data.skills) ? data.skills : {};
  for (const job of JOB_IDS) save.skills[job] = readJobSkills(job, save.jobs[job].level, skills[job]);
  // 開けた宝箱は、地図にも出る（見つけた記録に必ず入れる）
  const found = new Set([...(Array.isArray(data.found) ? data.found.filter(isFindableId) : []), ...save.chests]);
  save.found = MAP_PLACES.filter((p) => found.has(p.id)).map((p) => p.id).slice(0, MAP_FOUND_MAX);
  const shards = new Set(Array.isArray(data.shards) ? data.shards.filter(isShardId) : []);
  save.shards = WIND_SHARDS.filter((s) => shards.has(s.id)).map((s) => s.id);
  const rewards = Array.isArray(data.shardRewards) ? data.shardRewards : [];
  save.shardRewards = SHARD_REWARDS.filter((r) => rewards.includes(r.count)).map((r) => r.count);
  save.ringSolved = data.ringSolved === true;
  const stats = isObj(data.stats) ? data.stats : {};
  for (const job of JOB_IDS) save.stats[job] = readStats(save.jobs[job].level, stats[job]);
  return save;
}

/**
 * 保存されていたものを、今の版の形に読み替える。読めないものは null。
 * SAVE_MIN_VERSION より古い版（版の番号がないものも）は、名前だけ残して新しいキャラにする。
 * 今より新しい版は読めない（古い server が壊さないように）
 */
export function migrateSave(raw: unknown, fallbackName = defaultName()): PlayerSave | null {
  if (!isObj(raw)) return null;
  const version = typeof raw.version === "number" ? raw.version : 0;
  if (version < SAVE_MIN_VERSION) return newPlayerSave(sanitizeName(raw.name) ?? fallbackName);
  if (version === SAVE_VERSION) return fromCurrent(raw, fallbackName);
  return null;
}

/** 効いている料理を読む（知らない料理・残り時間のないものは捨てる） */
function readBuff(v: unknown): BuffSave | null {
  if (!isObj(v) || !isDishId(v.dish)) return null;
  const left = typeof v.left === "number" && Number.isFinite(v.left) ? Math.min(COOK_BUFF_SEC, v.left) : 0;
  if (left <= 0) return null;
  return { dish: v.dish, quality: toInt(v.quality, 1, DISH_MAX_STAR, 1), left };
}

function readLevel(v: unknown): LevelSave {
  const o = isObj(v) ? v : {};
  const level = toInt(o.level, 1, MAX_LEVEL, 1);
  const exp = level >= MAX_LEVEL ? 0 : toInt(o.exp, 0, Number.MAX_SAFE_INTEGER, 0);
  return { level, exp };
}

/** 持ち物を読む（知らない種類は捨て、同じ種類はまとめ、決まった並び順にする） */
function readItems(v: unknown): InventoryEntry[] {
  const counts = new Map<string, number>();
  if (Array.isArray(v)) {
    for (const e of v) {
      if (!isObj(e) || !isItemId(e.item)) continue;
      const add = toInt(e.count, 0, MAX_ITEM_STACK, 0);
      counts.set(e.item, Math.min(MAX_ITEM_STACK, (counts.get(e.item) ?? 0) + add));
    }
  }
  return ITEM_IDS.filter((item) => (counts.get(item) ?? 0) > 0).map((item) => ({ item, count: counts.get(item)! }));
}

/** 装備1つを読む。知らない種類は捨てる */
function readEquip(v: unknown): EquipSave | null {
  if (!isObj(v) || !isEquipId(v.id)) return null;
  return { id: v.id, quality: toInt(v.quality, 1, EQUIP_MAX_QUALITY, 1), plus: toInt(v.plus, 0, EQUIP_MAX_PLUS, 0) };
}

function toInt(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(v)));
}
