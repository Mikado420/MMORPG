import {
  type CombatStats,
  type DropSnapshot,
  type EquipmentView,
  type EnemySnapshot,
  type EnemySpawn,
  type HitEvent,
  type InventoryEntry,
  type ItemId,
  type PickupEvent,
  type PlayerSnapshot,
  type WalkableFn,
} from "@mmorpg/shared";
import { Drops, type Picker } from "./drops.js";
import { Enemies } from "./enemies.js";
import { PlayerCombat } from "./playerCombat.js";
import { PlayerProgress } from "./playerProgress.js";
import { PlayerUpdates } from "./playerUpdates.js";
import { createPlayerSim, playerSnapshot, queueInputs, type PlayerSim } from "./playerSim.js";

/** テストで変えたいときだけ渡すもの */
export interface RoomSimOptions {
  /** 乱数（敵の動き・ドロップの抽選に使う） */
  rng?: () => number;
  /** 敵の出現位置 */
  spawns?: readonly EnemySpawn[];
  /** 今の時刻（ミリ秒。鍛冶のミニゲームの時間を測るのに使う） */
  now?: () => number;
}

/**
 * 部屋の中の計算の土台（人の出入り・状態の取り出し・テスト用の操作）。
 * tick ごとの計算と、装備・持ち物を使うなどの操作は roomSim.ts の RoomSim で行う
 */
export abstract class RoomSimBase {
  protected players = new Map<string, PlayerSim>();
  readonly enemies: Enemies;
  readonly drops: Drops;
  /** 攻撃の当たり判定とダメージ */
  protected combat: PlayerCombat;
  /** 前回 takePickups() を呼んでから拾われたアイテム */
  protected pickups: PickupEvent[] = [];
  /** 本人・全員に送り直すものの印 */
  protected updates = new PlayerUpdates(this.players);
  protected rng: () => number;
  /** 今の時刻（ミリ秒。昼と夜・鍛冶のミニゲームの時間に使う） */
  protected now: () => number;
  /** 計算した回数 */
  tickCount = 0;

  /**
   * @param walkable 入れない場所の判定（client の予測と同じ式）
   * @param respawnEnemies 倒された敵が、しばらくして戻ってくるか（洞窟では戻らない）
   */
  constructor(
    protected walkable: WalkableFn,
    options: RoomSimOptions,
    defaultSpawns: readonly EnemySpawn[] | undefined,
    respawnEnemies = true,
  ) {
    const rng = options.rng ?? Math.random;
    this.rng = rng;
    this.now = options.now ?? Date.now;
    this.enemies = new Enemies(options.spawns ?? defaultSpawns, rng, respawnEnemies);
    this.drops = new Drops(this.walkable, rng);
    this.combat = new PlayerCombat(this.enemies, this.drops, this.walkable, this.players, (id) => this.updates.inventoryChanged(id), rng);
  }

  /** 入室・復活するときに立つ場所 */
  protected abstract spawnPoint(): { x: number; z: number };

  /** 退室したときに呼ぶ（その人の途中の作業を片付ける） */
  protected onPlayerRemoved(_id: string): void {}

  get size(): number {
    return this.players.size;
  }

  has(id: string): boolean {
    return this.players.has(id);
  }

  /** その人の今の位置と HP（いなければ null） */
  stateOf(id: string): { x: number; z: number; hp: number } | null {
    const sim = this.players.get(id);
    return sim ? { x: sim.move.x, z: sim.move.z, hp: sim.hp } : null;
  }

  /** ids の一覧（入室している人） */
  ids(): string[] {
    return [...this.players.keys()];
  }

  /**
   * 出現位置のまわりに置く。at はテストや、洞窟から戻ったときなど、場所を決めたいときだけ使う。
   * progress は保存されていた記録（なければ、はじめての人）
   */
  addPlayer(id: string, at?: { x: number; z: number }, progress = new PlayerProgress()): void {
    const spot = at ?? this.spawnPoint();
    this.players.set(id, createPlayerSim(spot.x, spot.z, progress));
    this.updates.join(id);
  }

  removePlayer(id: string): void {
    if (!this.players.delete(id)) return;
    this.combat.clearShots(id);
    this.updates.leave(id);
    this.onPlayerRemoved(id);
  }

  /** 前回呼んでから装備が変わった人と、その装備を取り出す */
  takeEquipmentUpdates(): Array<[string, EquipmentView]> {
    return this.updates.takeEquipment();
  }

  /** 入室・退室・名前の変更があれば、全員の名前の一覧を返す（なければ null） */
  takeNamesUpdate(): Array<{ id: string; name: string }> | null {
    return this.updates.takeNames();
  }

  /** テスト用：その人の戦闘の強さ（装備込み） */
  stats(id: string): CombatStats | null {
    return this.players.get(id)?.stats ?? null;
  }

  /** テスト用：飛んでいる魔法の弾の数 */
  get shotCount(): number {
    return this.combat.shotCount;
  }

  /** テスト用：当たった攻撃を取り出さずに見る */
  takeHitsPeek(): readonly HitEvent[] {
    return this.combat.peekHits();
  }

  /** テスト用：その人の MP を変える */
  setMp(id: string, mp: number): void {
    const sim = this.players.get(id);
    if (sim) sim.move.mp = mp;
  }

  /** テスト用：その人の HP を変える */
  setHp(id: string, hp: number): void {
    const sim = this.players.get(id);
    if (sim) sim.hp = hp;
  }

  /** テスト用：その人を (x, z) に移す */
  teleport(id: string, x: number, z: number): void {
    const sim = this.players.get(id);
    if (!sim) return;
    sim.move.x = x;
    sim.move.z = z;
  }

  /** テスト用：その人の持ち物にアイテムを足す */
  giveItem(id: string, item: ItemId, count: number): void {
    const sim = this.players.get(id);
    if (!sim) return;
    sim.progress.addItem(item, count);
    this.updates.inventoryChanged(id);
  }

  /** テスト用：その人のゴールドを足す */
  giveGold(id: string, amount: number): void {
    const sim = this.players.get(id);
    if (!sim) return;
    sim.progress.addGold(amount);
    this.updates.inventoryChanged(id);
  }

  /** その人のレベル・経験値・持ち物 */
  progressOf(id: string): PlayerProgress | undefined {
    return this.players.get(id)?.progress;
  }

  /** client から届いた入力の配列を受け取る。おかしなものは捨てる */
  receiveInputs(id: string, raw: unknown): void {
    const sim = this.players.get(id);
    if (sim) queueInputs(sim, raw);
  }

  /** 敵が狙える・アイテムを拾えるプレイヤーの一覧 */
  protected targets(): Array<Picker & { hp: number }> {
    const list: Array<Picker & { hp: number }> = [];
    for (const [id, { move, hp }] of this.players) list.push({ id, x: move.x, z: move.z, hp });
    return list;
  }

  /** 前回呼んでから当たった攻撃を取り出す（配信のたびに呼ぶ） */
  takeHits(): HitEvent[] {
    return this.combat.takeHits();
  }

  /** 前回呼んでから拾われたアイテムを取り出す（配信のたびに呼ぶ） */
  takePickups(): PickupEvent[] {
    const pickups = this.pickups;
    this.pickups = [];
    return pickups;
  }

  /** 前回呼んでから持ち物が変わった人と、その持ち物の一覧を取り出す */
  takeInventoryUpdates(): Array<[string, InventoryEntry[]]> {
    return this.updates.takeInventory();
  }

  enemySnapshot(): EnemySnapshot[] {
    return this.enemies.snapshot();
  }

  dropSnapshot(): DropSnapshot[] {
    return this.drops.snapshot();
  }

  /** 全員の今の状態 */
  snapshot(): PlayerSnapshot[] {
    return [...this.players].map(([id, sim]) => playerSnapshot(id, sim));
  }
}
