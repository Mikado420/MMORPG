import {
  CRAFT_IDS,
  EQUIP_MAX_PLUS,
  EQUIP_SLOTS,
  MAX_GEAR_BAG,
  canEquip,
  enhanceCost,
  enhanceRate,
  totalEquipBonus,
  ITEM_IDS,
  JOB_IDS,
  MAX_ITEM_STACK,
  defaultName,
  gainExp,
  newPlayerSave,
  type CraftId,
  type EnhanceOutcome,
  type EquipmentView,
  type EquipSave,
  type EquipSlot,
  type InventoryEntry,
  type ItemId,
  type JobId,
  type LevelSave,
  type PlayerSave,
} from "@mmorpg/shared";

/**
 * 1人ぶんの記録（名前、職業ごとのレベル・経験値、持ち物、装備、生産レベル）。
 * server だけが書き換える。変わったら dirty を立て、部屋がまとめて保存する
 */
export class PlayerProgress {
  name: string;
  job: JobId;
  private jobs: Record<JobId, LevelSave>;
  private items = new Map<ItemId, number>();
  private equipment: Record<EquipSlot, EquipSave | null>;
  /** 外した装備の袋 */
  private gear: EquipSave[];
  /** 強化に続けて失敗した回数（成功すると 0） */
  enhanceFails: number;
  private crafts: Record<CraftId, LevelSave>;
  /** まだ保存していない変化があるか */
  dirty = false;

  constructor(save: PlayerSave = newPlayerSave(defaultName())) {
    this.name = save.name;
    this.job = save.job;
    this.jobs = Object.fromEntries(JOB_IDS.map((j) => [j, { ...save.jobs[j] }])) as Record<JobId, LevelSave>;
    for (const { item, count } of save.items) this.items.set(item, count);
    this.equipment = { weapon: copyEquip(save.equipment.weapon), armor: copyEquip(save.equipment.armor) };
    this.gear = save.gear.map((g) => ({ ...g }));
    this.enhanceFails = save.enhanceFails;
    this.crafts = Object.fromEntries(CRAFT_IDS.map((c) => [c, { ...save.crafts[c] }])) as Record<CraftId, LevelSave>;
  }

  /** 今の職業のレベル */
  get level(): number {
    return this.jobs[this.job].level;
  }

  /** 今の職業の、今のレベルでたまっている経験値 */
  get exp(): number {
    return this.jobs[this.job].exp;
  }

  /** 今の職業に経験値を足す。上がったレベルの数を返す */
  gainExp(amount: number): number {
    const before = this.exp;
    const ups = gainExp(this.jobs[this.job], amount);
    if (ups > 0 || this.exp !== before) this.dirty = true;
    return ups;
  }

  /** 持ち物に足す（上限を超えたぶんは捨てる） */
  addItem(item: ItemId, count: number): void {
    this.items.set(item, Math.min(MAX_ITEM_STACK, (this.items.get(item) ?? 0) + count));
    this.dirty = true;
  }

  count(item: ItemId): number {
    return this.items.get(item) ?? 0;
  }

  /** 名前を変える（確かめ済みの名前を渡す） */
  rename(name: string): void {
    if (name === this.name) return;
    this.name = name;
    this.dirty = true;
  }

  /** 持ち物の一覧（決まった並び順。持っていないものは入れない） */
  inventory(): InventoryEntry[] {
    const list: InventoryEntry[] = [];
    for (const item of ITEM_IDS) {
      const count = this.items.get(item);
      if (count) list.push({ item, count });
    }
    return list;
  }

  /** 着けている装備 */
  equipped(slot: EquipSlot): EquipSave | null {
    return this.equipment[slot];
  }

  /** 装備が足す攻撃力・防御力 */
  equipBonus(): { attack: number; defense: number } {
    return totalEquipBonus(this.equipment);
  }

  /** 装備と袋の中身（client に送る形） */
  equipmentView(): EquipmentView {
    return {
      equipment: { weapon: copyEquip(this.equipment.weapon), armor: copyEquip(this.equipment.armor) },
      gear: this.gear.map((g) => ({ ...g })),
      enhanceFails: this.enhanceFails,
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

  /** 保存する形に直す */
  toSave(): PlayerSave {
    const save = newPlayerSave(this.name);
    save.job = this.job;
    for (const j of JOB_IDS) save.jobs[j] = { ...this.jobs[j] };
    save.items = this.inventory();
    save.equipment = { weapon: copyEquip(this.equipment.weapon), armor: copyEquip(this.equipment.armor) };
    save.gear = this.gear.map((g) => ({ ...g }));
    save.enhanceFails = this.enhanceFails;
    for (const c of CRAFT_IDS) save.crafts[c] = { ...this.crafts[c] };
    return save;
  }
}

function copyEquip(e: EquipSave | null): EquipSave | null {
  return e ? { ...e } : null;
}
