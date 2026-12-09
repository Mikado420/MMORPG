// 装備の種類・強さの計算・強化の確率と費用（B4）。計算して決めるのは server。client は表示にだけ使う

import { EQUIP_MAX_PLUS } from "./constants.js";
import type { ItemId } from "./items.js";
import type { EquipSave, EquipSlot, JobId } from "./save.js";
import { NEW_WEAPON_DEFS, type NewWeaponId } from "./weapons.js";

/** 装備の種類 */
export type EquipId =
  | "wood_sword"
  | "apprentice_staff"
  | "cloth_clothes"
  | "copper_sword"
  | "leather_armor"
  | "tusk_sword"
  | "hide_armor"
  | "horn_sword"
  | "bone_armor"
  | "guardian_staff"
  | "stone_armor"
  | "spore_sword"
  | "bark_armor"
  | "moss_hide_armor"
  | "lizard_armor"
  | "verdant_cloak"
  | "apprentice_greatsword"
  | "apprentice_daggers"
  | "apprentice_bow"
  | "apprentice_lyre"
  // 上位の武器（Z1）
  | NewWeaponId;

export interface EquipDef {
  id: EquipId;
  name: string;
  slot: EquipSlot;
  /** 着けられる職業（null なら誰でも） */
  job: JobId | null;
  /** ★1・+0 のときに足される攻撃力（武器）・防御力（防具） */
  attack: number;
  defense: number;
}

/** 翠風の外套の防御力（古樹皮の鎧 27 と守護神の苔皮鎧 34 の間） */
export const VERDANT_CLOAK_DEFENSE = 30;

export const EQUIP_DEFS: Record<EquipId, EquipDef> = {
  wood_sword: { id: "wood_sword", name: "樫の木剣", slot: "weapon", job: "swordsman", attack: 6, defense: 0 },
  apprentice_staff: { id: "apprentice_staff", name: "見習いの杖", slot: "weapon", job: "mage", attack: 5, defense: 0 },
  apprentice_greatsword: { id: "apprentice_greatsword", name: "見習いの大剣", slot: "weapon", job: "gladiator", attack: 7, defense: 0 },
  apprentice_daggers: { id: "apprentice_daggers", name: "見習いの双剣", slot: "weapon", job: "thief", attack: 5, defense: 0 },
  apprentice_bow: { id: "apprentice_bow", name: "見習いの弓", slot: "weapon", job: "hunter", attack: 5, defense: 0 },
  apprentice_lyre: { id: "apprentice_lyre", name: "見習いの竪琴", slot: "weapon", job: "cleric", attack: 3, defense: 0 },
  cloth_clothes: { id: "cloth_clothes", name: "旅人の服", slot: "armor", job: null, attack: 0, defense: 4 },
  copper_sword: { id: "copper_sword", name: "青銅の剣", slot: "weapon", job: "swordsman", attack: 10, defense: 0 },
  leather_armor: { id: "leather_armor", name: "旅人の革鎧", slot: "armor", job: null, attack: 0, defense: 8 },
  // 風車の丘の素材で作る（B6）
  tusk_sword: { id: "tusk_sword", name: "王牙の剣", slot: "weapon", job: "swordsman", attack: 15, defense: 0 },
  hide_armor: { id: "hide_armor", name: "硬革の胸当て", slot: "armor", job: null, attack: 0, defense: 13 },
  // ゴブリンの洞窟の宝箱のレシピ書で覚える（B7）
  horn_sword: { id: "horn_sword", name: "鬼角の剣", slot: "weapon", job: "swordsman", attack: 20, defense: 0 },
  bone_armor: { id: "bone_armor", name: "呪骨の鎧", slot: "armor", job: null, attack: 0, defense: 17 },
  // 湖底の遺跡の宝箱のレシピ書で覚える（C6）
  guardian_staff: { id: "guardian_staff", name: "蒼核の杖", slot: "weapon", job: "mage", attack: 16, defense: 0 },
  stone_armor: { id: "stone_armor", name: "古代石の鎧", slot: "armor", job: null, attack: 0, defense: 22 },
  // 古樹の根の迷宮の宝箱のレシピ書で覚える（C8）
  spore_sword: { id: "spore_sword", name: "深緑の剣", slot: "weapon", job: "swordsman", attack: 25, defense: 0 },
  bark_armor: { id: "bark_armor", name: "古樹皮の鎧", slot: "armor", job: null, attack: 0, defense: 27 },
  // 守護神の戦いの場の宝箱のレシピ書で覚える（D4）。守護神の苔皮と角で作る、誰でも着られる鎧
  moss_hide_armor: { id: "moss_hide_armor", name: "守護神の苔皮鎧", slot: "armor", job: null, attack: 0, defense: 34 },
  // 霧の渓谷の段階（I2）。ミストドラゴンのレシピ書（確率）で覚える、誰でも着られる鎧
  lizard_armor: { id: "lizard_armor", name: "岩蜥蜴の鱗鎧", slot: "armor", job: null, attack: 0, defense: 30 },
  // 風の欠片30個のごほうび（冒険者ギルドの受付からもらう。H7）。強さは古樹皮の鎧と守護神の苔皮鎧の間
  verdant_cloak: { id: "verdant_cloak", name: "翠風の外套", slot: "armor", job: null, attack: 0, defense: VERDANT_CLOAK_DEFENSE },
  // 剣士以外の上位の武器と、6職業の守護角の武器（Z1。weapons.ts）
  ...NEW_WEAPON_DEFS,
};

export const EQUIP_IDS = Object.keys(EQUIP_DEFS) as EquipId[];

export function isEquipId(v: unknown): v is EquipId {
  return typeof v === "string" && Object.hasOwn(EQUIP_DEFS, v);
}

/** 装備の枠の名前 */
export const SLOT_NAMES: Record<EquipSlot, string> = { weapon: "武器", armor: "防具" };
export const EQUIP_SLOTS: readonly EquipSlot[] = ["weapon", "armor"];

/** 装備品の持ち物（外した装備を入れておく袋）に入れられる最大の数 */
export const MAX_GEAR_BAG = 30;

/** 品質が1つ上がるごとに、足される強さが増える割合（★1 を 1 として） */
export const QUALITY_BONUS_RATE = 0.15;

/** 強化が1段階上がるごとに、足される強さが増える割合（+0 を 1 として） */
export const PLUS_BONUS_RATE = 0.05;

/** 装備1つが足す強さの倍率（品質と強化の段階から） */
export function equipMultiplier(quality: number, plus: number): number {
  return 1 + (quality - 1) * QUALITY_BONUS_RATE + plus * PLUS_BONUS_RATE;
}

/** 装備1つが足す攻撃力・防御力（四捨五入） */
export function equipBonus(e: EquipSave | null): { attack: number; defense: number } {
  if (!e || !isEquipId(e.id)) return { attack: 0, defense: 0 };
  const def = EQUIP_DEFS[e.id];
  const m = equipMultiplier(e.quality, e.plus);
  return { attack: Math.round(def.attack * m), defense: Math.round(def.defense * m) };
}

/** 装備した全部が足す攻撃力・防御力 */
export function totalEquipBonus(eq: Record<EquipSlot, EquipSave | null>): { attack: number; defense: number } {
  const w = equipBonus(eq.weapon);
  const a = equipBonus(eq.armor);
  return { attack: w.attack + a.attack, defense: w.defense + a.defense };
}

/** この職業がその装備を、その枠に着けられるか */
export function canEquip(job: JobId, slot: EquipSlot, e: EquipSave): boolean {
  if (!isEquipId(e.id)) return false;
  const def = EQUIP_DEFS[e.id];
  return def.slot === slot && (def.job === null || def.job === job);
}

/** 装備の表示名（「樫の木剣 ★1 +3」） */
export function equipLabel(e: EquipSave): string {
  const name = isEquipId(e.id) ? EQUIP_DEFS[e.id].name : e.id;
  return `${name} ${"★".repeat(e.quality)}${e.plus > 0 ? ` +${e.plus}` : ""}`;
}

/** 職業ごとの最初の武器（転職したとき、その職業の武器を持っていなければ渡す） */
export const STARTER_WEAPON: Record<JobId, EquipId> = {
  swordsman: "wood_sword",
  mage: "apprentice_staff",
  gladiator: "apprentice_greatsword",
  thief: "apprentice_daggers",
  hunter: "apprentice_bow",
  cleric: "apprentice_lyre",
};

/** その職業の最初の武器（品質★1・強化なし） */
export function starterWeapon(job: JobId): EquipSave {
  return { id: STARTER_WEAPON[job], quality: 1, plus: 0 };
}

/** 最初に持っている装備（品質★1・強化なし） */
export function starterEquipment(): Record<EquipSlot, EquipSave | null> {
  return {
    weapon: { id: "wood_sword", quality: 1, plus: 0 },
    armor: { id: "cloth_clothes", quality: 1, plus: 0 },
  };
}

// ---- 強化 ----

/** 強化が成功する確率（いまの段階 +0 → +1、+1 → +2 … の順。仮の値。I5 で調整してよい） */
export const ENHANCE_RATES: readonly number[] = [1, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2];

/** 強化の費用のお金（次の段階 × この値） */
export const ENHANCE_GOLD_PER_STEP = 50;

/** 強化に使う素材（次の段階が +1〜+3 / +4〜+6 / +7〜+10 の順） */
export type EnhanceMaterial = { item: ItemId; count: number };
const ENHANCE_TIERS: Record<EquipSlot, readonly (readonly EnhanceMaterial[])[]> = {
  weapon: [[{ item: "rusty_sword", count: 2 }], [{ item: "crystal_shard", count: 2 }], [{ item: "moss_core", count: 1 }]],
  armor: [
    [{ item: "old_bone", count: 2 }, { item: "old_straw", count: 1 }],
    [{ item: "ghost_cloth", count: 1 }, { item: "cursed_cloth", count: 1 }],
    [{ item: "moss_core", count: 1 }],
  ],
};

/** 強化の段階の上限に達しているか */
export function isMaxPlus(e: EquipSave): boolean {
  return e.plus >= EQUIP_MAX_PLUS;
}

/** いまの段階 plus から次の段階へ強化が成功する確率（0〜1） */
export function enhanceRate(plus: number): number {
  return ENHANCE_RATES[Math.min(Math.max(0, Math.floor(plus)), ENHANCE_RATES.length - 1)]!;
}

/** いまの段階 plus から次の段階へ強化するのに要る素材とお金 */
export function enhanceCost(slot: EquipSlot, plus: number): { materials: EnhanceMaterial[]; gold: number } {
  const next = Math.min(Math.max(0, Math.floor(plus)), EQUIP_MAX_PLUS - 1) + 1;
  const tier = next <= 3 ? 0 : next <= 6 ? 1 : 2;
  return { materials: ENHANCE_TIERS[slot][tier]!.map((m) => ({ ...m })), gold: next * ENHANCE_GOLD_PER_STEP };
}

/** 強化できる、鍛冶屋の親方からの距離（話しかけられる距離にこのぶんを足す。m） */
export const ENHANCE_RANGE_SLACK = 2;

// ---- 職業に合わせた装備の整え（転職・読み込み） ----

/** 着けている装備と、外した装備の袋 */
export interface GearState {
  equipment: Record<EquipSlot, EquipSave | null>;
  gear: EquipSave[];
}

/** 装備の強さ（攻撃力と防御力の合計。どれを着けるか選ぶのに使う） */
function gearPower(e: EquipSave): number {
  const b = equipBonus(e);
  return b.attack + b.defense;
}

/**
 * 職業に合わせて、装備を整える（渡したものは書き換えず、整えた結果を返す）。
 * - その職業に合わない装備は外して袋に入れ、かわりに、袋にあるその枠で一番強い装備を着ける
 *   （なければ、武器の枠だけは、その職業の最初の武器を渡す）
 * - fillEmpty なら、空いている枠にも同じように着ける（転職したとき。読み込みのときは、外していたままにする）
 * 袋に入れる場所がなければ null（maxBag は袋の最大の数）
 */
export function adaptEquipmentToJob(
  job: JobId,
  equipment: Record<EquipSlot, EquipSave | null>,
  gear: readonly EquipSave[],
  fillEmpty: boolean,
  maxBag: number = MAX_GEAR_BAG,
): GearState | null {
  const copy = (e: EquipSave | null): EquipSave | null => (e ? { ...e } : null);
  const eq: Record<EquipSlot, EquipSave | null> = { weapon: copy(equipment.weapon), armor: copy(equipment.armor) };
  const bag = gear.map((g) => ({ ...g }));
  for (const slot of EQUIP_SLOTS) {
    const cur = eq[slot];
    if (cur ? canEquip(job, slot, cur) : !fillEmpty) continue;
    // 袋の中で、その枠に着けられる一番強いもの（同じ強さなら前にあるもの）
    let best = -1;
    bag.forEach((g, i) => {
      if (canEquip(job, slot, g) && (best < 0 || gearPower(g) > gearPower(bag[best]!))) best = i;
    });
    if (best >= 0) {
      const next = bag[best]!;
      if (cur) bag[best] = cur;
      else bag.splice(best, 1);
      eq[slot] = { ...next };
      continue;
    }
    if (cur) {
      if (bag.length >= maxBag) return null;
      bag.push(cur);
    }
    eq[slot] = slot === "weapon" ? starterWeapon(job) : null;
  }
  return { equipment: eq, gear: bag };
}
