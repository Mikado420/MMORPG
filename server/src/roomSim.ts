import {
  INPUT_BURST,
  INPUT_CATCHUP_QUEUE,
  POTION_HEAL_HP,
  SIM_DT,
  SIM_TICK_RATE,
  stepMovement,
  type CombatStats,
  type DropSnapshot,
  type EquipSlot,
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
import { regenerate, respawn, tickDead } from "./playerVitals.js";
import { PlayerUpdates } from "./playerUpdates.js";
import { createPlayerSim, playerSnapshot, queueInputs, statsWithEquipment, type PlayerSim } from "./playerSim.js";

function isEquipSlot(v: unknown): v is EquipSlot {
  return v === "weapon" || v === "armor";
}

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
 * 部屋の中の計算のうち、外の大陸と洞窟で同じところ（通信には関わらない）。
 * client から受け取った入力をためておき、tick ごとに shared の移動計算で進める。
 * 攻撃の当たり判定とダメージ、敵の動き、ドロップと入手、経験値、装備の付け外しもここで決める。
 * 出現・復活の場所や、部屋ごとの仕掛け（石碑・鍛冶・宝箱など）は、受け継いだ部屋で決める
 */
export abstract class RoomSim {
  protected players = new Map<string, PlayerSim>();
  readonly enemies: Enemies;
  readonly drops: Drops;
  /** 攻撃の当たり判定とダメージ */
  protected combat: PlayerCombat;
  /** 前回 takePickups() を呼んでから拾われたアイテム */
  private pickups: PickupEvent[] = [];
  /** 本人・全員に送り直すものの印 */
  protected updates = new PlayerUpdates(this.players);
  protected rng: () => number;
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
    this.enemies = new Enemies(options.spawns ?? defaultSpawns, rng, respawnEnemies);
    this.drops = new Drops(this.walkable, rng);
    this.combat = new PlayerCombat(this.enemies, this.drops, this.walkable, this.players, (id) => this.updates.inventoryChanged(id));
  }

  /** 入室・復活するときに立つ場所 */
  protected abstract spawnPoint(): { x: number; z: number };

  /** 生きている人が、その回の入力を処理したあとに呼ぶ（石碑に触れるなど） */
  protected afterPlayerStep(_id: string, _sim: PlayerSim): void {}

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

  /** 袋の index 番目の装備を着ける。攻撃力・防御力はすぐ変わる */
  equip(id: string, index: unknown): void {
    const sim = this.players.get(id);
    if (sim && typeof index === "number" && sim.progress.equip(index)) this.equipmentChanged(id, sim);
  }

  /** 装備を外す */
  unequip(id: string, slot: unknown): void {
    const sim = this.players.get(id);
    if (sim && isEquipSlot(slot) && sim.progress.unequip(slot)) this.equipmentChanged(id, sim);
  }

  /** 回復薬を使う（今は回復薬だけ）。倒れている・HP が満タン・持っていないときは使わない。使えたら true */
  useItem(id: string, item: unknown): boolean {
    const sim = this.players.get(id);
    if (!sim || item !== "potion" || sim.hp <= 0 || sim.hp >= sim.stats.maxHp) return false;
    if (!sim.progress.removeItem("potion", 1)) return false;
    sim.hp = Math.min(sim.stats.maxHp, sim.hp + POTION_HEAL_HP);
    this.updates.inventoryChanged(id);
    return true;
  }

  protected equipmentChanged(id: string, sim: PlayerSim): void {
    sim.stats = statsWithEquipment(sim.progress);
    this.updates.equipmentChanged(id);
  }

  /** 前回呼んでから装備が変わった人と、その装備を取り出す */
  takeEquipmentUpdates(): Array<[string, EquipmentView]> {
    return this.updates.takeEquipment();
  }

  /** 名前を変える（確かめ済みの名前を渡す） */
  rename(id: string, name: string): void {
    const progress = this.players.get(id)?.progress;
    if (!progress || progress.name === name) return;
    progress.rename(name);
    this.updates.namesChanged();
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

  /** 決まった間隔で呼び、たまった入力を処理する */
  tick(deltaMs: number): void {
    this.tickCount++;
    const dt = deltaMs / 1000;
    const gained = dt * SIM_TICK_RATE;
    this.enemies.tick(
      dt,
      this.targets(),
      this.walkable,
      (e, p, power) => {
        p.hp = this.combat.enemyHit(e, p.id, power);
      },
      (e, target, amount) => this.combat.enemyHealed(e, target, amount),
      (id, x, z) => this.pullPlayer(id, x, z),
    );
    for (const [id, sim] of this.players) {
      if (sim.blessLeft > 0) sim.blessLeft = Math.max(0, sim.blessLeft - dt);
      if (sim.hp <= 0) {
        // 倒れている間は入力を受け付けず、復活の時間が来たら出現位置で立ち上がる
        if (sim.queue.length > 0) sim.lastSeq = sim.queue[sim.queue.length - 1]!.seq;
        sim.queue.length = 0;
        if (tickDead(sim, dt)) {
          const spot = this.spawnPoint();
          respawn(sim, spot.x, spot.z);
        }
        continue;
      }
      regenerate(sim, dt);
      this.combat.tickSlash(id, sim, dt);
      sim.tokens = Math.min(INPUT_BURST, sim.tokens + gained);
      // 入力はまとめて届くが、ふだんは1回に1つずつ進めて動きを滑らかにする
      let steps = sim.queue.length > INPUT_CATCHUP_QUEUE ? 2 : 1;
      while (steps > 0 && sim.tokens >= 1 && sim.queue.length > 0) {
        const input = sim.queue.shift()!;
        stepMovement(sim.move, input, SIM_DT, this.walkable);
        if (input.skill === 1 || input.skill === 2) this.combat.skill(id, sim, input.skill);
        if (input.attack) this.combat.attack(id, sim);
        sim.tokens -= 1;
        sim.lastSeq = input.seq;
        steps--;
      }
      this.afterPlayerStep(id, sim);
    }
    this.combat.tickShots(dt);
    for (const p of this.drops.tick(dt, this.targets())) {
      this.players.get(p.playerId)?.progress.addItem(p.item, p.count);
      this.updates.inventoryChanged(p.playerId);
      this.pickups.push(p);
    }
  }

  /** 敵の舌に引き寄せられて (x, z) へ動く。倒れている・入れない場所なら動かない */
  private pullPlayer(id: string, x: number, z: number): boolean {
    const sim = this.players.get(id);
    if (!sim || sim.hp <= 0 || !this.walkable(x, z)) return false;
    sim.move.x = x;
    sim.move.z = z;
    return true;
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
