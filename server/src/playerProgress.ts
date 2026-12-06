import {
  CRAFT_IDS,
  ITEM_IDS,
  JOB_IDS,
  MAX_ITEM_STACK,
  defaultName,
  gainExp,
  newPlayerSave,
  type CraftId,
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
  private crafts: Record<CraftId, LevelSave>;
  /** まだ保存していない変化があるか */
  dirty = false;

  constructor(save: PlayerSave = newPlayerSave(defaultName())) {
    this.name = save.name;
    this.job = save.job;
    this.jobs = Object.fromEntries(JOB_IDS.map((j) => [j, { ...save.jobs[j] }])) as Record<JobId, LevelSave>;
    for (const { item, count } of save.items) this.items.set(item, count);
    this.equipment = { weapon: copyEquip(save.equipment.weapon), armor: copyEquip(save.equipment.armor) };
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

  /** 保存する形に直す */
  toSave(): PlayerSave {
    const save = newPlayerSave(this.name);
    save.job = this.job;
    for (const j of JOB_IDS) save.jobs[j] = { ...this.jobs[j] };
    save.items = this.inventory();
    save.equipment = { weapon: copyEquip(this.equipment.weapon), armor: copyEquip(this.equipment.armor) };
    for (const c of CRAFT_IDS) save.crafts[c] = { ...this.crafts[c] };
    return save;
  }
}

function copyEquip(e: EquipSave | null): EquipSave | null {
  return e ? { ...e } : null;
}
