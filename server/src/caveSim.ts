import {
  CAVE_BOSS_EXIT_X,
  CAVE_BOSS_EXIT_Z,
  CAVE_CAMPS,
  CAVE_CHEST_LOOT,
  CAVE_CHEST_RANGE,
  CAVE_CHEST_X,
  CAVE_CHEST_Z,
  CAVE_EXIT_RANGE,
  CAVE_EXIT_X,
  CAVE_EXIT_Z,
  CAVE_RECIPE_BOOKS,
  CAVE_START_RADIUS,
  CAVE_START_X,
  CAVE_START_Z,
  caveScale,
  expandCamps,
  isCaveWalkable,
  type CaveLeaveFailReason,
  type CaveStatusMessage,
  type ChestMessage,
  type InventoryEntry,
} from "@mmorpg/shared";
import type { PlayerProgress } from "./playerProgress.js";
import type { PlayerSim } from "./playerSim.js";
import { RoomSim, type RoomSimOptions } from "./roomSim.js";

/**
 * D1 ゴブリンの洞窟の中の計算（通信には関わらない）。入った人たちだけの専用の空間。
 * 共通の計算（移動・攻撃・敵・ドロップ）は RoomSim。ここでは、入口の広間での出現・復活、
 * 人数に合わせた敵の強さ、族長を倒したあとの宝箱と帰り道、出口を受け持つ。
 * 倒された敵は戻ってこない。誰もいなくなったら、部屋（CaveRoom）がこの計算ごと作り直す
 */
export class CaveSim extends RoomSim {
  /** 族長を倒したか */
  cleared = false;
  /** 宝箱を開けた人（合言葉。入り直しても2回は開けられない） */
  private opened = new Set<string>();
  /** 入っている人の id → 合言葉（宝箱を開けた人を覚えるのに使う） */
  private keys = new Map<string, string>();
  /** 洞窟の様子を送り直す人 */
  private statusDirty = new Set<string>();
  private chestResults: Array<[string, ChestMessage]> = [];

  constructor(options: RoomSimOptions = {}) {
    super(isCaveWalkable, options, expandCamps(CAVE_CAMPS), false);
    this.enemies.setScale(caveScale(1));
  }

  /** 入口の広間の、少しずらした場所 */
  protected spawnPoint(): { x: number; z: number } {
    const a = this.rng() * Math.PI * 2;
    const r = Math.sqrt(this.rng()) * CAVE_START_RADIUS;
    const x = CAVE_START_X + Math.sin(a) * r;
    const z = CAVE_START_Z + Math.cos(a) * r;
    return isCaveWalkable(x, z) ? { x, z } : { x: CAVE_START_X, z: CAVE_START_Z };
  }

  /** 入室させる。key はその人の合言葉（宝箱を開けたかを覚える） */
  override addPlayer(id: string, at?: { x: number; z: number }, progress?: PlayerProgress, key: string = id): void {
    super.addPlayer(id, at, progress);
    this.keys.set(id, key);
    this.statusDirty.add(id);
    this.enemies.setScale(caveScale(this.size));
  }

  override removePlayer(id: string): void {
    super.removePlayer(id);
    this.keys.delete(id);
    this.statusDirty.delete(id);
    this.enemies.setScale(caveScale(Math.max(1, this.size)));
  }

  /** その人の合言葉を覚える（入室のあとに呼ぶ） */
  setKey(id: string, key: string): void {
    if (this.keys.has(id)) this.keys.set(id, key);
  }

  override tick(deltaMs: number): void {
    super.tick(deltaMs);
    if (!this.cleared && this.enemies.all().some((e) => e.def.boss && e.hp <= 0)) {
      this.cleared = true;
      for (const id of this.players.keys()) this.statusDirty.add(id);
    }
  }

  /** 族長を倒したあと、宝箱に触れたら開ける（1人1回。中身はその人だけに入る） */
  protected override afterPlayerStep(id: string, sim: PlayerSim): void {
    if (!this.cleared) return;
    const key = this.keys.get(id) ?? id;
    if (this.opened.has(key)) return;
    if (Math.hypot(sim.move.x - CAVE_CHEST_X, sim.move.z - CAVE_CHEST_Z) > CAVE_CHEST_RANGE) return;
    this.opened.add(key);
    this.chestResults.push([id, this.openChest(sim.progress)]);
    this.updates.inventoryChanged(id);
    this.updates.equipmentChanged(id);
    this.statusDirty.add(id);
  }

  /** 宝箱の中身を渡す。素材と、まだ覚えていないレシピ書を1つ（覚えたレシピは鍛冶で使える） */
  private openChest(progress: PlayerProgress): ChestMessage {
    const items: InventoryEntry[] = [];
    for (const rule of CAVE_CHEST_LOOT) {
      if (this.rng() >= rule.chance) continue;
      const count = rule.min + Math.floor(this.rng() * (rule.max - rule.min + 1));
      progress.addItem(rule.item, count);
      items.push({ item: rule.item, count });
    }
    const recipe = CAVE_RECIPE_BOOKS.find((id) => progress.learnRecipe(id));
    return { type: "chest", items, ...(recipe ? { recipe } : {}) };
  }

  /** 外に出られるか（出口のそば、または族長を倒したあとの帰り道の光のそば）。出られないときは理由 */
  leaveCheck(id: string): CaveLeaveFailReason | null {
    const sim = this.players.get(id);
    if (!sim || sim.hp <= 0) return "dead";
    const { x, z } = sim.move;
    if (Math.hypot(x - CAVE_EXIT_X, z - CAVE_EXIT_Z) <= CAVE_EXIT_RANGE) return null;
    if (this.cleared && Math.hypot(x - CAVE_BOSS_EXIT_X, z - CAVE_BOSS_EXIT_Z) <= CAVE_EXIT_RANGE) return null;
    return "far";
  }

  /** 前回呼んでから、洞窟の様子が変わった人と、その人に送る様子を取り出す */
  takeStatusUpdates(): Array<[string, CaveStatusMessage]> {
    const list: Array<[string, CaveStatusMessage]> = [];
    for (const id of this.statusDirty) {
      const key = this.keys.get(id) ?? id;
      list.push([id, { type: "cave", cleared: this.cleared, opened: this.opened.has(key) }]);
    }
    this.statusDirty.clear();
    return list;
  }

  /** 前回呼んでから宝箱を開けた人と、手に入れたもの */
  takeChestResults(): Array<[string, ChestMessage]> {
    const list = this.chestResults;
    this.chestResults = [];
    return list;
  }
}
