import {
  BREW_DEFS,
  BREW_MAX_BATCH_LIMIT,
  MAX_ITEM_STACK,
  POTION_IDS,
  brewExp,
  brewMaterials,
  craftQuality,
  gainExp,
  isBrewKnown,
  isPotionId,
  potionItemId,
  type BrewFinishOutcome,
  type CraftFailReason,
  type PotionId,
} from "@mmorpg/shared";
import { CookingProgress } from "./playerCooking.js";

/** 調合に関する記録の操作（薬を作る）。server だけが行う。薬は品質ごとの別アイテム（★1は店の薬と同じ id） */
export class BrewingProgress extends CookingProgress {
  /** 使える調合のレシピ */
  knownPotions(): PotionId[] {
    return POTION_IDS.filter((id) => isBrewKnown(id, this.recipes));
  }

  /** レシピ書を買って、調合を覚える（すでに使える・知らない薬なら false） */
  learnPotion(id: string): boolean {
    if (!isPotionId(id) || this.knownPotions().includes(id)) return false;
    this.recipes.push(id);
    this.dirty = true;
    return true;
  }

  /** そのレシピを count 個、今作れるか。作れないときは理由（距離・時間の確認は呼ぶ側） */
  checkBrew(id: unknown, count: unknown): CraftFailReason | null {
    if (!isPotionId(id)) return "unknown_recipe";
    const def = BREW_DEFS[id];
    if (!isBrewKnown(id, this.recipes)) return "locked";
    if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > BREW_MAX_BATCH_LIMIT) return "bad_count";
    if (this.crafts.brewing.level < def.minLevel) return "level";
    if (brewMaterials(def, count).some((m) => this.count(m.item) < m.count)) return "no_material";
    if (this.count(potionItemId(id, 1)) + count > MAX_ITEM_STACK) return "bag_full";
    return null;
  }

  /** ミニゲームの成績で、count 個まとめて作る（素材は個数ぶん減り、薬は持ち物に入る） */
  finishBrew(id: unknown, count: unknown, scores: readonly number[]): BrewFinishOutcome {
    const reason = this.checkBrew(id, count);
    if (reason) return { ok: false, reason };
    const def = BREW_DEFS[id as PotionId];
    const n = count as number;
    const { quality, raw, capped } = craftQuality(scores, this.crafts.brewing.level);
    // 持ち物の上限は品質ごとの種類で数えるので、ここで確かめる
    const item = potionItemId(def.id, quality);
    if (this.count(item) + n > MAX_ITEM_STACK) return { ok: false, reason: "bag_full" };
    for (const m of brewMaterials(def, n)) this.items.set(m.item, this.count(m.item) - m.count);
    this.items.set(item, this.count(item) + n);
    const exp = brewExp(def, n, quality);
    const levelUps = gainExp(this.crafts.brewing, exp);
    this.dirty = true;
    return { ok: true, recipe: def.id, count: n, quality, raw, capped, exp, level: this.crafts.brewing.level, levelUps };
  }
}
