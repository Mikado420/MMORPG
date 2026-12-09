// 上位の武器（Z1）。剣士の武器の段階（木→銅→王牙→角飾り→王胞子）と同じ段階を、ほかの5職業にも作り、
// 6職業すべてに守護角の武器を足す。素材・レシピ書の手に入れ方・必要な生産レベルは、剣士の同じ段階に合わせる。
// 数値は仮。職業の役割に合わせて、最初の武器の攻撃の比に合わせて段階ごとに伸ばす（E9 の差が2倍以内を保つ）

import type { EquipDef, EquipId } from "./equipment.js";
import type { ItemId } from "./items.js";
import type { RecipeDef } from "./craft.js";
import type { JobId } from "./save.js";

/** 武器の段階（最初の武器の次から。添字 0〜4） */
export const WEAPON_STAGES = ["copper", "tusk", "horn", "spore", "mist", "warden"] as const;
export type WeaponStage = (typeof WEAPON_STAGES)[number];

/** 職業ごとの武器の種類 */
export type WeaponKind = "sword" | "greatsword" | "daggers" | "bow" | "lyre" | "staff";
export const JOB_WEAPON_KIND: Record<JobId, WeaponKind> = {
  swordsman: "sword",
  mage: "staff",
  gladiator: "greatsword",
  thief: "daggers",
  hunter: "bow",
  cleric: "lyre",
};

/** この段階で新しく足す武器（剣士の木〜深緑の剣と、魔道士の蒼核の杖は、もとからある） */
export type NewWeaponId = Exclude<`${WeaponStage}_${WeaponKind}`, `${"copper" | "tusk" | "horn" | "spore"}_sword` | "horn_staff">;

/** 職業ごとの、武器の段階の並び（最初の武器、青銅、王牙、鬼角、深緑、霧鋼・霧晶、守護角）。段階の数は全職業で同じ */
export const WEAPON_LINES: Record<JobId, readonly EquipId[]> = {
  swordsman: ["wood_sword", "copper_sword", "tusk_sword", "horn_sword", "spore_sword", "mist_sword", "warden_sword"],
  mage: ["apprentice_staff", "copper_staff", "tusk_staff", "guardian_staff", "spore_staff", "mist_staff", "warden_staff"],
  gladiator: ["apprentice_greatsword", "copper_greatsword", "tusk_greatsword", "horn_greatsword", "spore_greatsword", "mist_greatsword", "warden_greatsword"],
  thief: ["apprentice_daggers", "copper_daggers", "tusk_daggers", "horn_daggers", "spore_daggers", "mist_daggers", "warden_daggers"],
  hunter: ["apprentice_bow", "copper_bow", "tusk_bow", "horn_bow", "spore_bow", "mist_bow", "warden_bow"],
  cleric: ["apprentice_lyre", "copper_lyre", "tusk_lyre", "horn_lyre", "spore_lyre", "mist_lyre", "warden_lyre"],
};

/** 新しい武器の名前（段階ごとの飾り＋武器の名前） */
const STAGE_NAME: Record<WeaponStage, string> = { copper: "青銅の", tusk: "王牙の", horn: "鬼角の", spore: "深緑の", mist: "霧鋼の", warden: "守護角の" };
/** 霧の段階の、杖と竪琴だけ名前が違う（霧晶） */
const MIST_CRYSTAL_NAME = "霧晶の";
/** 青銅の段階の弓だけ、名前が違う */
const COPPER_BOW_NAME = "狩人の短弓";
const KIND_NAME: Record<WeaponKind, string> = { sword: "剣", greatsword: "大剣", daggers: "双剣", bow: "弓", lyre: "竪琴", staff: "杖" };

/** 新しい武器の攻撃力（★1・+0）。霧の段階は、深緑と守護角のちょうど真ん中。職業の最初の武器の強さの比に合わせる（剣士・魔道士の今ある武器は equipment.ts） */
const NEW_ATTACK: Record<JobId, readonly [number, number, number, number, number, number]> = {
  swordsman: [10, 15, 20, 25, 28, 30],
  mage: [10, 14, 16, 21, 23, 25],
  gladiator: [12, 16, 20, 23, 27, 30],
  thief: [8, 12, 17, 21, 23, 25],
  hunter: [8, 12, 19, 25, 28, 30],
  cleric: [5, 8, 10, 13, 14, 15],
};

/** もとからある武器（equipment.ts に直接書いてある） */
const EXISTING = new Set<string>(["copper_sword", "tusk_sword", "horn_sword", "spore_sword", "guardian_staff"]);

/** 新しく足す武器の定義 */
export const NEW_WEAPON_DEFS: Record<NewWeaponId, EquipDef> = (() => {
  const out: Record<string, EquipDef> = {};
  for (const job of Object.keys(WEAPON_LINES) as JobId[]) {
    WEAPON_LINES[job].forEach((id, i) => {
      if (i === 0 || EXISTING.has(id)) return;
      const stage = WEAPON_STAGES[i - 1]!;
      const kind = JOB_WEAPON_KIND[job];
      const prefix = stage === "mist" && (kind === "staff" || kind === "lyre") ? MIST_CRYSTAL_NAME : STAGE_NAME[stage];
      out[id] = { id, name: id === "copper_bow" ? COPPER_BOW_NAME : `${prefix}${KIND_NAME[kind]}`, slot: "weapon", job, attack: NEW_ATTACK[job][i - 1]!, defense: 0 };
    });
  }
  return out as Record<NewWeaponId, EquipDef>;
})();

/** 段階ごとの作り方（素材・リングの回数・経験値・生産レベル・最初から使えるか）。剣士の同じ段階に合わせる */
interface StageRecipe {
  materials: ReadonlyArray<{ item: ItemId; count: number }>;
  rings: number;
  exp: number;
  minLevel: number;
  starter: boolean;
}
export const WEAPON_STAGE_RECIPE: Record<WeaponStage, StageRecipe> = {
  copper: { materials: [{ item: "crude_iron", count: 2 }, { item: "beast_fang", count: 2 }], rings: 4, exp: 12, minLevel: 1, starter: true },
  tusk: { materials: [{ item: "boar_king_tusk", count: 1 }, { item: "crude_iron", count: 4 }, { item: "hard_hide", count: 1 }], rings: 5, exp: 25, minLevel: 3, starter: true },
  horn: { materials: [{ item: "chief_horn", count: 1 }, { item: "old_arrowhead", count: 3 }, { item: "crude_iron", count: 5 }], rings: 5, exp: 35, minLevel: 4, starter: false },
  spore: { materials: [{ item: "king_spore", count: 1 }, { item: "poison_spore", count: 3 }, { item: "iron_ore", count: 4 }], rings: 5, exp: 55, minLevel: 5, starter: false },
  // 霧の渓谷の段階：ミストドラゴンのレシピ書。弓だけリザードスケイルの代わりにミストフライの翼膜（MIST_BOW_MATERIALS）
  mist: { materials: [{ item: "silver_ore", count: 4 }, { item: "lizard_scale", count: 2 }, { item: "crystal_shard", count: 2 }, { item: "mist_feather", count: 1 }], rings: 5, exp: 68, minLevel: 6, starter: false },
  // 守護神の戦いの場の宝箱のレシピ書。守護神の角と、聖域の花・銀鉱石で作る
  warden: { materials: [{ item: "guardian_horn", count: 1 }, { item: "guardian_moss_hide", count: 1 }, { item: "sanctuary_flower", count: 1 }, { item: "silver_ore", count: 4 }], rings: 5, exp: 80, minLevel: 7, starter: false },
};

/** 霧鋼の弓の材料（リザードスケイルの代わりにミストフライの翼膜） */
const MIST_BOW_MATERIALS: StageRecipe["materials"] = [{ item: "silver_ore", count: 4 }, { item: "eagle_feather", count: 2 }, { item: "crystal_shard", count: 2 }, { item: "mist_feather", count: 1 }];

/** 新しい武器のレシピ（レシピの id は、できあがる装備の id と同じ） */
export const NEW_WEAPON_RECIPES: Record<NewWeaponId, Omit<RecipeDef, "id"> & { id: NewWeaponId }> = (() => {
  const out: Record<string, RecipeDef> = {};
  for (const id of Object.keys(NEW_WEAPON_DEFS) as NewWeaponId[]) {
    const stage = id.split("_")[0] as WeaponStage;
    out[id] = { id: id as never, name: NEW_WEAPON_DEFS[id].name, craft: "smithing", result: id, ...WEAPON_STAGE_RECIPE[stage], ...(id === "mist_bow" ? { materials: MIST_BOW_MATERIALS } : {}) };
  }
  return out as never;
})();

/** その段階のレシピ書で覚える新しい武器（ダンジョンの宝箱の一覧に足す） */
export function weaponBooks(stage: WeaponStage): NewWeaponId[] {
  return (Object.keys(NEW_WEAPON_RECIPES) as NewWeaponId[]).filter((id) => id.startsWith(`${stage}_`) && !NEW_WEAPON_RECIPES[id].starter);
}

/** 武器の段階（0：最初の武器、1〜6：上位の武器）。武器でない・知らない装備は 0 */
export function weaponTier(id: string | null | undefined): number {
  if (!id) return 0;
  for (const line of Object.values(WEAPON_LINES)) {
    const i = (line as readonly string[]).indexOf(id);
    if (i >= 0) return i;
  }
  return 0;
}
