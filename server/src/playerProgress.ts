import { ITEM_IDS, MAX_ITEM_STACK, gainExp, type InventoryEntry, type ItemId, type LevelState } from "@mmorpg/shared";

/**
 * 1人ぶんのレベル・経験値・持ち物（server だけが書き換える）。
 * 今は部屋を出ると消える（保存は先のマイルストーンで行う）
 */
export class PlayerProgress implements LevelState {
  level = 1;
  exp = 0;
  private items = new Map<ItemId, number>();

  /** 経験値を足す。上がったレベルの数を返す */
  gainExp(amount: number): number {
    return gainExp(this, amount);
  }

  /** 持ち物に足す（上限を超えたぶんは捨てる） */
  addItem(item: ItemId, count: number): void {
    this.items.set(item, Math.min(MAX_ITEM_STACK, (this.items.get(item) ?? 0) + count));
  }

  count(item: ItemId): number {
    return this.items.get(item) ?? 0;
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
}
