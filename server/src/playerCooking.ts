import {
  COOK_BUFF_SEC,
  COOK_MAX_BATCH_LIMIT,
  DISH_DEFS,
  MAX_ITEM_STACK,
  cookExp,
  cookMaterials,
  craftQuality,
  dishItemId,
  gainExp,
  isDishId,
  isDishKnown,
  parseDishItem,
  DISH_IDS,
  type BuffSave,
  type CookFinishOutcome,
  type CraftFailReason,
  type DishId,
} from "@mmorpg/shared";
import { ProgressData } from "./playerProgressData.js";

/** 料理に関する記録の操作（料理を作る・食べる・効き目の時間を進める）。server だけが行う */
export class CookingProgress extends ProgressData {
  /** 使える料理のレシピ */
  knownDishes(): DishId[] {
    return DISH_IDS.filter((id) => isDishKnown(id, this.recipes));
  }

  /** 効いている料理（なければ null）。コピーを返す */
  currentBuff(): BuffSave | null {
    return this.buff ? { ...this.buff } : null;
  }

  /** 料理を食べる（持っていなければ false）。効き目は新しい料理に入れ替わり、時間は最初から数える */
  eat(item: unknown): boolean {
    const d = parseDishItem(item);
    if (!d || this.count(item as never) < 1) return false;
    this.items.set(item as never, this.count(item as never) - 1);
    this.buff = { dish: d.dish, quality: d.quality, left: COOK_BUFF_SEC };
    this.dirty = true;
    return true;
  }

  /**
   * 効き目の残り時間を進める（部屋にいるあいだだけ呼ぶ。ログアウト中は呼ばれないので減らない）。
   * 切れたら true。保存の印は、効き目が変わったときだけ付ける（毎回は付けない）
   */
  tickBuff(dt: number): boolean {
    if (!this.buff) return false;
    this.buff.left -= dt;
    if (this.buff.left > 0) return false;
    this.buff = null;
    this.dirty = true;
    return true;
  }

  /** そのレシピを count 個、今作れるか。作れないときは理由（距離・時間の確認は呼ぶ側） */
  checkCook(id: unknown, count: unknown): CraftFailReason | null {
    if (!isDishId(id)) return "unknown_recipe";
    const def = DISH_DEFS[id];
    if (!isDishKnown(id, this.recipes)) return "locked";
    if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > COOK_MAX_BATCH_LIMIT) return "bad_count";
    if (this.crafts.cooking.level < def.minLevel) return "level";
    if (cookMaterials(def, count).some((m) => this.count(m.item) < m.count)) return "no_material";
    // 作った料理が持ち物の上限を超えるときは作らない（捨てることになるので）
    if (this.count(dishItemId(id, 1)) + count > MAX_ITEM_STACK) return "bag_full";
    return null;
  }

  /** ミニゲームの成績で、count 個まとめて作る（素材は個数ぶん減り、料理は持ち物に入る） */
  finishCook(id: unknown, count: unknown, scores: readonly number[]): CookFinishOutcome {
    const reason = this.checkCook(id, count);
    if (reason) return { ok: false, reason };
    const def = DISH_DEFS[id as DishId];
    const n = count as number;
    const { quality, raw, capped } = craftQuality(scores, this.crafts.cooking.level);
    // 持ち物の上限は品質ごとの種類で数えるので、ここで確かめる
    const item = dishItemId(def.id, quality);
    if (this.count(item) + n > MAX_ITEM_STACK) return { ok: false, reason: "bag_full" };
    for (const m of cookMaterials(def, n)) this.items.set(m.item, this.count(m.item) - m.count);
    this.items.set(item, this.count(item) + n);
    const exp = cookExp(def, n, quality);
    const levelUps = gainExp(this.crafts.cooking, exp);
    this.dirty = true;
    return { ok: true, recipe: def.id, count: n, quality, raw, capped, exp, level: this.crafts.cooking.level, levelUps };
  }
}
