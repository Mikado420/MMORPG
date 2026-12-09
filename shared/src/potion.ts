// 薬の種類と、薬のアイテム（E8）。薬は品質（★1〜5）ごとに別のアイテムとして持ち物に入る。
// ★1は店で買える薬と同じアイテム（potion・antidote）なので、店の薬と調合した★1は重なって数える

export type PotionId = "potion" | "antidote" | "mp_potion" | "hi_potion" | "hi_mp_potion" | "panacea";
export const POTION_IDS: readonly PotionId[] = ["potion", "antidote", "mp_potion", "hi_potion", "hi_mp_potion", "panacea"];

export const POTION_NAMES: Record<PotionId, string> = {
  potion: "ポーション",
  antidote: "アンチドート",
  mp_potion: "マナポーション",
  hi_potion: "ハイポーション",
  hi_mp_potion: "ハイマナポーション",
  panacea: "パナケア",
};

/** 薬の品質の最大（装備・料理と同じ★5） */
export const POTION_MAX_STAR = 5;

/** ★2〜5の薬のアイテム id（★1は薬の id そのもの） */
export type PotionStar = 2 | 3 | 4 | 5;
export type PotionItemId = `${PotionId}_${PotionStar}`;
const HIGH_STARS: readonly PotionStar[] = [2, 3, 4, 5];

/** ポーション（★1）で回復する HP */
export const POTION_HEAL_HP = 60;
/** ハイポーション（★1）で回復する HP */
export const HI_POTION_HEAL_HP = 150;
/** MP ポーション（★1）で回復する MP の割合（最大 MP に対して） */
export const MP_POTION_HEAL_RATIO = 0.3;
/** アンチドートは毒を治し、★が1つ上がるごとに HP も少し回復する */
export const ANTIDOTE_HEAL_PER_STAR = 15;
/** ハイマナポーション（★1）で回復する MP の割合 */
export const HI_MP_POTION_HEAL_RATIO = 0.7;
/** パナケアは状態異常をすべて治し、★が1つ上がるごとに HP も回復する */
export const PANACEA_HEAL_PER_STAR = 25;
/** ★が1つ上がるごとに増える割合（ポーション・ハイポーション・MP ポーションの回復量） */
export const POTION_PER_STAR = 0.25;

/** 持ち物に入る薬のアイテム id（★1は薬の id そのもの） */
export function potionItemId(potion: PotionId, quality: number): PotionId | PotionItemId {
  const q = Math.min(POTION_MAX_STAR, Math.max(1, Math.round(quality)));
  return q === 1 ? potion : (`${potion}_${q}` as PotionItemId);
}

/** 持ち物に入る★2〜5の薬のアイテム id の一覧（種類ごと、品質の低い順） */
export const POTION_HIGH_ITEM_IDS: readonly PotionItemId[] = POTION_IDS.flatMap((p) => HIGH_STARS.map((q) => potionItemId(p, q) as PotionItemId));

/** 薬のアイテムの名前（例「ポーション ★3」。★1は ★ を付けない店の名前のまま） */
export function potionItemName(potion: PotionId, quality: number): string {
  return quality <= 1 ? POTION_NAMES[potion] : `${POTION_NAMES[potion]} ★${quality}`;
}

/** アイテム id が薬なら、その種類と品質（★1は薬の id そのもの）。違えば null */
export function parsePotionItem(item: unknown): { potion: PotionId; quality: number } | null {
  if (typeof item !== "string") return null;
  const base = POTION_IDS.find((p) => p === item);
  if (base) return { potion: base, quality: 1 };
  const m = /^([a-z_]+)_([2-5])$/.exec(item);
  const potion = m ? POTION_IDS.find((p) => p === m[1]) : undefined;
  return m && potion ? { potion, quality: Number(m[2]) } : null;
}

export function isPotionId(v: unknown): v is PotionId {
  return typeof v === "string" && (POTION_IDS as readonly string[]).includes(v);
}

/** 薬の効き目。hp は回復する HP、mpRatio は回復する MP の割合、cure は毒を治すか */
export interface PotionEffect {
  hp: number;
  mpRatio: number;
  cure: boolean;
}

export function potionEffect(potion: PotionId, quality: number): PotionEffect {
  const q = Math.min(POTION_MAX_STAR, Math.max(1, quality));
  const mult = 1 + POTION_PER_STAR * (q - 1);
  switch (potion) {
    case "potion": return { hp: Math.round(POTION_HEAL_HP * mult), mpRatio: 0, cure: false };
    case "hi_potion": return { hp: Math.round(HI_POTION_HEAL_HP * mult), mpRatio: 0, cure: false };
    case "mp_potion": return { hp: 0, mpRatio: Math.min(1, MP_POTION_HEAL_RATIO * mult), cure: false };
    case "hi_mp_potion": return { hp: 0, mpRatio: Math.min(1, HI_MP_POTION_HEAL_RATIO * mult), cure: false };
    case "panacea": return { hp: PANACEA_HEAL_PER_STAR * (q - 1), mpRatio: 0, cure: true };
    default: return { hp: ANTIDOTE_HEAL_PER_STAR * (q - 1), mpRatio: 0, cure: true };
  }
}

/** 効き目の説明（例「HP +75」「MP +45%」「毒を治す」） */
export function potionText(potion: PotionId, quality: number): string {
  const e = potionEffect(potion, quality);
  const parts: string[] = [];
  if (e.cure) parts.push(potion === "panacea" ? "状態異常をすべて治す" : "毒を治す");
  if (e.hp > 0) parts.push(`HP +${e.hp}`);
  if (e.mpRatio > 0) parts.push(`MP +${Math.round(e.mpRatio * 100)}%`);
  return parts.join("・");
}
