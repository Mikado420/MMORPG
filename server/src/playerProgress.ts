import {
  isFindableId,
  CRAFT_MAX_BATCH,
  RECIPE_DEFS,
  craftExp,
  craftMaterials,
  craftQuality,
  isRecipeKnown,
  isRecipeId,
  type CraftFailReason,
  type CraftFinishOutcome,
  type RecipeId,
  EQUIP_MAX_PLUS,
  EQUIP_SLOTS,
  MAX_GEAR_BAG,
  adaptEquipmentToJob,
  canEquip,
  enhanceCost,
  enhanceRate,
  JOB_IDS,
  MAX_ITEM_STACK,
  gainExp,
  type EnhanceOutcome,
  type EquipmentView,
  type EquipSave,
  type EquipSlot,
  type ItemId,
  type JobChangeOutcome,
  type JobId,
  type SteleId,
  type DungeonId,
  MAX_GOLD,
  SELL_PRICES,
  buyPrice,
  isItemId,
  isRecipeBookId,
  isShopCount,
  RECIPE_BOOKS,
  type RecipeBookId,
  type PoiDef,
  type ShopDef,
  type ShopOutcome,
} from "@mmorpg/shared";
import { copyEquip } from "./playerProgressData.js";
import { ShardProgress } from "./playerShards.js";

/**
 * 1人ぶんの記録を書き換える操作（server だけが行う）。変わったら dirty を立て、部屋がまとめて保存する
 */
export class PlayerProgress extends ShardProgress {
  /** 石碑に触れたことを覚える。はじめて触れたら true */
  learnStele(id: SteleId): boolean {
    if (this.steles.has(id)) return false;
    this.steles.add(id);
    this.dirty = true;
    return true;
  }

  /** 場所を見つけたことを覚える。はじめて見つけたものの id を返す */
  discover(ids: readonly string[]): string[] {
    const fresh = [...new Set(ids)].filter((id) => isFindableId(id) && !this.found.has(id));
    for (const id of fresh) this.found.add(id);
    if (fresh.length > 0) this.dirty = true;
    return fresh;
  }

  /** そのダンジョンの中ボスを倒したことを覚える。はじめてなら true */
  recordBoss(id: DungeonId): boolean {
    if (this.bosses.has(id)) return false;
    this.bosses.add(id);
    this.dirty = true;
    return true;
  }

  /** 今の職業に経験値を足す。上がったレベルの数を返す */
  gainExp(amount: number): number {
    const before = this.exp;
    const ups = gainExp(this.jobs[this.job], amount);
    if (ups > 0 || this.exp !== before) this.dirty = true;
    return ups;
  }

  /**
   * 転職する。レベル・経験値は職業ごとに残り、変わるのは今の職業だけ。
   * 今の装備が新しい職業に合わなければ外して袋に入れ、その職業の装備を持っていれば（一番強いものを）着ける。
   * 持っていなければ最初の武器を渡す。外す装備を入れる袋がなければ、何も変えずに断る
   */
  changeJob(job: unknown): JobChangeOutcome {
    if (!JOB_IDS.includes(job as JobId)) return { ok: false, reason: "unknown" };
    if (job === this.job) return { ok: false, reason: "same" };
    const next = job as JobId;
    const adapted = adaptEquipmentToJob(next, this.equipment, this.gear, true, MAX_GEAR_BAG);
    if (!adapted) return { ok: false, reason: "bag_full" };
    this.job = next;
    this.equipment = adapted.equipment;
    this.gear = adapted.gear;
    this.dirty = true;
    return { ok: true, job: next };
  }

  /** 持ち物に足す（上限を超えたぶんは捨てる） */
  addItem(item: ItemId, count: number): void {
    this.items.set(item, Math.min(MAX_ITEM_STACK, (this.items.get(item) ?? 0) + count));
    this.dirty = true;
  }

  /** ゴールドを足す（上限を超えたぶんは捨てる） */
  addGold(amount: number): void {
    if (amount <= 0) return;
    this.gold = Math.min(MAX_GOLD, this.gold + amount);
    this.dirty = true;
  }

  /** 持ち物から減らす（足りなければ false で、何も減らさない） */
  removeItem(item: ItemId, count: number): boolean {
    if (count < 1 || this.count(item) < count) return false;
    this.items.set(item, this.count(item) - count);
    this.dirty = true;
    return true;
  }

  /** 店で買う（その店の値段で。ゴールドが足りない・持ちきれないときは何も変えない） */
  buy(shop: ShopDef, item: unknown, count: unknown): ShopOutcome {
    if (!isItemId(item)) return { ok: false, reason: "unknown_item" };
    if (!isShopCount(count)) return { ok: false, reason: "bad_count" };
    const price = buyPrice(shop, item);
    if (price === null) return { ok: false, reason: "not_sold" };
    if (isRecipeBookId(item)) return this.buyRecipeBook(item, price, count);
    if (this.gold < price * count) return { ok: false, reason: "no_gold" };
    if (this.count(item) + count > MAX_ITEM_STACK) return { ok: false, reason: "full" };
    this.gold -= price * count;
    this.addItem(item, count);
    return { ok: true, action: "buy", item, count, gold: this.gold };
  }

  /** レシピ書を買う（1冊だけ。買うとすぐレシピを覚え、持ち物には入らない） */
  private buyRecipeBook(item: RecipeBookId, price: number, count: number): ShopOutcome {
    const book = RECIPE_BOOKS[item];
    if (count !== 1) return { ok: false, reason: "bad_count" };
    const known = book.kind === "dish" ? this.knownDishes().includes(book.recipe) : this.knownPotions().includes(book.recipe);
    if (known) return { ok: false, reason: "known" };
    if (this.gold < price) return { ok: false, reason: "no_gold" };
    this.gold -= price;
    if (book.kind === "dish") this.learnDish(book.recipe);
    else this.learnPotion(book.recipe);
    this.dirty = true;
    return { ok: true, action: "buy", item, count, gold: this.gold };
  }

  /** 店に売る（素材もアイテムも、決まった値段で買い取ってもらえる） */
  sell(item: unknown, count: unknown): ShopOutcome {
    if (!isItemId(item)) return { ok: false, reason: "unknown_item" };
    if (!isShopCount(count)) return { ok: false, reason: "bad_count" };
    if (!this.removeItem(item, count)) return { ok: false, reason: "no_item" };
    this.addGold(SELL_PRICES[item] * count);
    return { ok: true, action: "sell", item, count, gold: this.gold };
  }

  /** その場所を使ったことにして、また使えるようになる時刻（ミリ秒）を覚える */
  setCooldown(poi: PoiDef, readyAt: number): void {
    this.cooldowns.set(poi.id, readyAt);
    this.dirty = true;
  }

  /** 宝箱を開けたことにする（はじめて開けたなら true） */
  markChestOpened(poi: PoiDef): boolean {
    if (poi.kind !== "chest" || this.chests.has(poi.id)) return false;
    this.chests.add(poi.id);
    this.dirty = true;
    return true;
  }

  /** 名前を変える（確かめ済みの名前を渡す） */
  rename(name: string): void {
    if (name === this.name) return;
    this.name = name;
    this.dirty = true;
  }

  /** 装備と袋の中身（client に送る形） */
  equipmentView(): EquipmentView {
    return {
      equipment: { weapon: copyEquip(this.equipment.weapon), armor: copyEquip(this.equipment.armor) },
      gear: this.gear.map((g) => ({ ...g })),
      enhanceFails: this.enhanceFails,
      job: this.job,
      jobs: this.jobLevels(),
      smithing: this.craftLevel("smithing"),
      cooking: this.craftLevel("cooking"),
      buff: this.currentBuff(),
      recipes: this.knownRecipes(),
      dishes: this.knownDishes(),
      brewing: this.craftLevel("brewing"),
      potions: this.knownPotions(),
      skills: this.jobSkills(),
      stats: this.jobStatPoints(),
    };
  }

  /**
   * 袋の index 番目の装備を着ける（着けていた装備は、その場所に入れ替わる）。
   * 着けられない（番号がない・枠や職業に合わない）ときは false
   */
  equip(index: number): boolean {
    const item = Number.isInteger(index) ? this.gear[index] : undefined;
    if (!item) return false;
    const slot = EQUIP_SLOTS.find((s) => canEquip(this.job, s, item));
    if (!slot) return false;
    const old = this.equipment[slot];
    this.equipment[slot] = item;
    if (old) this.gear[index] = old;
    else this.gear.splice(index, 1);
    this.dirty = true;
    return true;
  }

  /** 装備を外して袋に入れる。袋がいっぱい・着けていないときは false */
  unequip(slot: EquipSlot): boolean {
    const item = this.equipment[slot];
    if (!item || this.gear.length >= MAX_GEAR_BAG) return false;
    this.gear.push(item);
    this.equipment[slot] = null;
    this.dirty = true;
    return true;
  }

  /** 袋に装備を足す（鍛冶で作ったとき。いっぱいなら false） */
  addGear(item: EquipSave): boolean {
    if (this.gear.length >= MAX_GEAR_BAG) return false;
    this.gear.push({ ...item });
    this.dirty = true;
    return true;
  }

  /**
   * 着けている装備を1段階強化する。素材を使い、roll（0〜1 の乱数）が成功率より小さければ成功。
   * 失敗しても装備は壊れず、段階も下がらない（素材だけ失う）。続けて失敗した回数は救済に使う
   */
  enhance(slot: EquipSlot, roll: number): EnhanceOutcome {
    const item = this.equipment[slot];
    if (!item) return { ok: false, reason: "no_equip" };
    if (item.plus >= EQUIP_MAX_PLUS) return { ok: false, reason: "max" };
    const cost = enhanceCost(slot, item.plus);
    if (this.count(cost.item) < cost.count) return { ok: false, reason: "no_material" };
    const rate = enhanceRate(item.plus, this.enhanceFails);
    this.items.set(cost.item, this.count(cost.item) - cost.count);
    const success = roll < rate;
    if (success) {
      item.plus++;
      this.enhanceFails = 0;
    } else {
      this.enhanceFails++;
    }
    this.dirty = true;
    return { ok: true, success, rate, plus: item.plus };
  }

  /** レシピ書を使って、レシピを覚える。すでに使える・知らないレシピなら false */
  learnRecipe(id: string): boolean {
    if (!isRecipeId(id) || isRecipeKnown(id, this.recipes)) return false;
    this.recipes.push(id);
    this.dirty = true;
    return true;
  }

  /** そのレシピを count 個、今作れるか。作れないときは理由（距離・時間の確認は呼ぶ側） */
  checkCraft(id: unknown, count: unknown): CraftFailReason | null {
    if (!isRecipeId(id)) return "unknown_recipe";
    const def = RECIPE_DEFS[id];
    if (!isRecipeKnown(id, this.recipes)) return "locked";
    if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > CRAFT_MAX_BATCH) return "bad_count";
    if (this.crafts[def.craft].level < def.minLevel) return "level";
    if (count > MAX_GEAR_BAG - this.gear.length) return "bag_full";
    if (craftMaterials(def, count).some((m) => this.count(m.item) < m.count)) return "no_material";
    return null;
  }

  /**
   * ミニゲームの成績で、count 個まとめて作る（素材は個数ぶん減り、できた装備は袋に入る）。
   * 成績の形・かかった時間は呼ぶ側で確かめ済みとする。作れなければ理由を返す
   */
  finishCraft(id: unknown, count: unknown, scores: readonly number[]): CraftFinishOutcome {
    const reason = this.checkCraft(id, count);
    if (reason) return { ok: false, reason };
    const def = RECIPE_DEFS[id as RecipeId];
    const n = count as number;
    for (const m of craftMaterials(def, n)) this.items.set(m.item, this.count(m.item) - m.count);
    const { quality, raw, capped } = craftQuality(scores, this.crafts[def.craft].level);
    for (let i = 0; i < n; i++) this.gear.push({ id: def.result, quality, plus: 0 });
    const exp = craftExp(def, n, quality);
    const levelUps = gainExp(this.crafts[def.craft], exp);
    this.dirty = true;
    return { ok: true, recipe: def.id, count: n, quality, raw, capped, exp, level: this.crafts[def.craft].level, levelUps };
  }
}
