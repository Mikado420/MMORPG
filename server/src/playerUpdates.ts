import type { DungeonId, EquipmentView, InventoryEntry, SteleId } from "@mmorpg/shared";
import type { PlayerSim } from "./playerSim.js";

/** 石碑の記録の知らせ（本人にだけ送る） */
export interface SteleUpdate {
  id: string;
  known: SteleId[];
  bosses: DungeonId[];
  learned?: SteleId;
  found: string[];
}

/**
 * 本人に送り直すもの（持ち物・装備・石碑の記録）と、全員に送り直す名前の一覧の、変わった印。
 * 配信のたびに take* で取り出す
 */
export class PlayerUpdates {
  private inventory = new Set<string>();
  private equipment = new Set<string>();
  /** 値は新しく触れた石碑（入室したときは undefined） */
  private steles = new Map<string, SteleId | undefined>();
  /** 場所の記録（開けた宝箱・待ち時間・祈りの強化）が変わった人 */
  private poi = new Set<string>();
  private names = false;

  constructor(private players: ReadonlyMap<string, PlayerSim>) {}

  /** 入室した人には全部送る。名前の一覧は全員に送り直す */
  join(id: string): void {
    this.inventory.add(id);
    this.equipment.add(id);
    this.steles.set(id, undefined);
    this.poi.add(id);
    this.names = true;
  }

  leave(id: string): void {
    this.inventory.delete(id);
    this.equipment.delete(id);
    this.steles.delete(id);
    this.poi.delete(id);
    this.names = true;
  }

  inventoryChanged(id: string): void {
    this.inventory.add(id);
  }

  equipmentChanged(id: string): void {
    this.equipment.add(id);
  }

  steleLearned(id: string, stele: SteleId): void {
    this.steles.set(id, stele);
  }

  /** 場所を見つけた（石碑の知らせと同じ message で、見つけた場所の一覧を送り直す） */
  placeFound(id: string): void {
    if (!this.steles.has(id)) this.steles.set(id, undefined);
  }

  poiChanged(id: string): void {
    this.poi.add(id);
  }

  /** 前回呼んでから場所の記録が変わった人の id */
  takePoi(): string[] {
    const ids = [...this.poi].filter((id) => this.players.has(id));
    this.poi.clear();
    return ids;
  }

  namesChanged(): void {
    this.names = true;
  }

  /** 前回呼んでから持ち物が変わった人と、その持ち物の一覧 */
  takeInventory(): Array<[string, InventoryEntry[]]> {
    return this.take(this.inventory, (sim) => sim.progress.inventory());
  }

  /** 前回呼んでから装備が変わった人と、その装備 */
  takeEquipment(): Array<[string, EquipmentView]> {
    return this.take(this.equipment, (sim) => sim.progress.equipmentView());
  }

  /** 前回呼んでから石碑の記録が変わった人と、知っている石碑・新しく触れた石碑 */
  takeSteles(): SteleUpdate[] {
    const list: SteleUpdate[] = [];
    for (const [id, learned] of this.steles) {
      const sim = this.players.get(id);
      if (sim) list.push({ id, known: sim.progress.knownSteles(), bosses: sim.progress.defeatedBosses(), found: sim.progress.foundPlaces(), ...(learned ? { learned } : {}) });
    }
    this.steles.clear();
    return list;
  }

  /** 入室・退室・名前の変更があれば、全員の名前の一覧（なければ null） */
  takeNames(): Array<{ id: string; name: string }> | null {
    if (!this.names) return null;
    this.names = false;
    return [...this.players].map(([id, sim]) => ({ id, name: sim.progress.name }));
  }

  private take<T>(ids: Set<string>, view: (sim: PlayerSim) => T): Array<[string, T]> {
    const list: Array<[string, T]> = [];
    for (const id of ids) {
      const sim = this.players.get(id);
      if (sim) list.push([id, view(sim)]);
    }
    ids.clear();
    return list;
  }
}
