// 毒の状態異常と、持ち物から使う消耗品（回復薬・解毒薬）（C7）。毒にする・HP を減らす・治すのは server

import { parseDishItem } from "./dish.js";
import type { ItemId } from "./items.js";

/** 毒が続く時間（秒）。毒の中でまた毒を受けると、この時間に戻る */
export const POISON_SEC = 12;
/** 毒で HP が減る間隔（秒） */
export const POISON_TICK_SEC = 1;
/** 1回に減る HP：最大 HP のこの割合（切り上げ。少なくとも POISON_MIN_DAMAGE） */
export const POISON_DAMAGE_RATIO = 0.02;
export const POISON_MIN_DAMAGE = 2;
/** 毒だけでは倒れない（HP はこの値より下がらない） */
export const POISON_MIN_HP = 1;

/** 毒で1回に減る HP */
export function poisonDamage(maxHp: number): number {
  return Math.max(POISON_MIN_DAMAGE, Math.ceil(maxHp * POISON_DAMAGE_RATIO));
}

/** 持ち物の画面から使える消耗品（回復薬は HP を回復、解毒薬は毒を治す。料理は食べて強くなる） */
export const USABLE_ITEMS: readonly ItemId[] = ["potion", "antidote"];

export function isUsableItem(item: unknown): item is ItemId {
  return typeof item === "string" && ((USABLE_ITEMS as readonly string[]).includes(item) || parseDishItem(item) !== null);
}
