import {
  INPUT_BURST,
  INPUT_CATCHUP_QUEUE,
  SIM_DT,
  SIM_TICK_RATE,
  ENHANCE_RANGE_SLACK,
  NPCS,
  NPC_CONFIG,
  PLAZA_X,
  PLAZA_Z,
  isWalkable,
  stepMovement,
  type DropSnapshot,
  type CraftFinishOutcome,
  type CraftStartOutcome,
  type EnhanceOutcome,
  type EquipSlot,
  type EquipmentView,
  type EnemySnapshot,
  type EnemySpawn,
  type HitEvent,
  type InventoryEntry,
  type PickupEvent,
  type PlayerSnapshot,
} from "@mmorpg/shared";
import { CraftSessions } from "./craftSession.js";
import { Drops, type Picker } from "./drops.js";
import { Enemies } from "./enemies.js";
import { PlayerCombat } from "./playerCombat.js";
import { PlayerProgress } from "./playerProgress.js";
import { regenerate, respawn, spawnPoint, tickDead } from "./playerVitals.js";
import { PlayerUpdates, type SteleUpdate } from "./playerUpdates.js";
import { touchSteles, warp, type WarpOutcome } from "./steleTravel.js";
import { createPlayerSim, playerSnapshot, queueInputs, statsWithEquipment, type PlayerSim } from "./playerSim.js";

function isEquipSlot(v: unknown): v is EquipSlot {
  return v === "weapon" || v === "armor";
}

/** テストで変えたいときだけ渡すもの */
export interface WorldSimOptions {
  /** 乱数（敵の動き・ドロップの抽選に使う） */
  rng?: () => number;
  /** 敵の出現位置 */
  spawns?: readonly EnemySpawn[];
  /** 今の時刻（ミリ秒。鍛冶のミニゲームの時間を測るのに使う） */
  now?: () => number;
}

/**
 * 部屋の中の計算（通信には関わらない）。
 * client から受け取った入力をためておき、tick ごとに shared の移動計算で進める。
 * 攻撃の当たり判定とダメージ、敵の動き、ドロップと入手、経験値もここで決める。
 */
export class WorldSim {
  private players = new Map<string, PlayerSim>();
  readonly enemies: Enemies;
  readonly drops: Drops;
  /** 攻撃の当たり判定とダメージ */
  private combat: PlayerCombat;
  /** 前回 takePickups() を呼んでから拾われたアイテム */
  private pickups: PickupEvent[] = [];
  /** 本人・全員に送り直すものの印 */
  private updates = new PlayerUpdates(this.players);
  private rng: () => number;
  private crafts: CraftSessions;
  /** 計算した回数 */
  tickCount = 0;

  /** @param heights 地形の高さデータ（入れない場所の判定に使う） */
  constructor(
    private heights: Float32Array,
    options: WorldSimOptions = {},
  ) {
    const rng = options.rng ?? Math.random;
    this.rng = rng;
    this.crafts = new CraftSessions(options.now ?? Date.now);
    this.enemies = new Enemies(options.spawns, rng);
    this.drops = new Drops(this.walkable, rng);
    this.combat = new PlayerCombat(this.enemies, this.drops, this.walkable, this.players);
  }

  private walkable = (x: number, z: number): boolean => isWalkable(this.heights, x, z);

  get size(): number {
    return this.players.size;
  }

  has(id: string): boolean {
    return this.players.has(id);
  }

  /**
   * 王都の転移の石碑の前（出現位置のまわり）に、少しずらして置く（入れない場所なら中心に置く）。
   * at はテストで場所を決めたいときだけ使う。progress は保存されていた記録（なければ、はじめての人）
   */
  addPlayer(id: string, at?: { x: number; z: number }, progress = new PlayerProgress()): void {
    const spot = at ?? spawnPoint(this.walkable);
    this.players.set(id, createPlayerSim(spot.x, spot.z, progress));
    this.updates.join(id);
  }

  removePlayer(id: string): void {
    if (!this.players.delete(id)) return;
    this.updates.leave(id);
    this.crafts.cancel(id);
  }

  /** 鍛冶を始める（鍛冶屋の親方の近くで）。結果を返す（頼んだ人にだけ知らせる） */
  craftStart(id: string, recipe: unknown, count: unknown): CraftStartOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    if (sim.hp <= 0) return { ok: false, reason: "dead" };
    return this.crafts.start(id, sim.progress, this.nearSmith(sim.move.x, sim.move.z), recipe, count);
  }

  /** ミニゲームの成績を受け取って作る。作ったら持ち物・装備を送り直す */
  craftFinish(id: string, scores: unknown): CraftFinishOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    if (sim.hp <= 0) {
      this.crafts.cancel(id);
      return { ok: false, reason: "dead" };
    }
    const out = this.crafts.finish(id, sim.progress, this.nearSmith(sim.move.x, sim.move.z), scores);
    if (out.ok) {
      this.updates.inventoryChanged(id);
      this.equipmentChanged(id, sim);
    }
    return out;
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

  /** 鍛冶屋の親方の近くで、着けている装備を強化する。結果を返す（頼んだ人にだけ知らせる） */
  enhance(id: string, slot: unknown): EnhanceOutcome | null {
    const sim = this.players.get(id);
    if (!sim || !isEquipSlot(slot) || sim.hp <= 0) return null;
    if (!this.nearSmith(sim.move.x, sim.move.z)) return { ok: false, reason: "far" };
    const out = sim.progress.enhance(slot, this.rng());
    if (out.ok) {
      this.updates.inventoryChanged(id);
      this.equipmentChanged(id, sim);
    }
    return out;
  }

  /** 鍛冶屋の親方に話しかけられる距離にいるか（歩いてずれるぶんを少し許す） */
  private nearSmith(x: number, z: number): boolean {
    const smith = NPCS.find((n) => n.role === "smith");
    if (!smith) return false;
    return Math.hypot(PLAZA_X + smith.dx - x, PLAZA_Z + smith.dz - z) <= NPC_CONFIG.talkRange + ENHANCE_RANGE_SLACK;
  }

  private equipmentChanged(id: string, sim: PlayerSim): void {
    sim.stats = statsWithEquipment(sim.progress);
    this.updates.equipmentChanged(id);
  }

  /** 前回呼んでから装備が変わった人と、その装備を取り出す */
  takeEquipmentUpdates(): Array<[string, EquipmentView]> {
    return this.updates.takeEquipment();
  }

  /** 転移の石碑で、触れたことのある別の石碑へ移る。結果を返す（頼んだ人にだけ知らせる） */
  warp(id: string, to: unknown): WarpOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    const out = warp(sim, to);
    if (out.ok) this.crafts.cancel(id);
    return out;
  }

  /** 前回呼んでから石碑の記録が変わった人と、知っている石碑・新しく触れた石碑を取り出す */
  takeSteleUpdates(): SteleUpdate[] {
    return this.updates.takeSteles();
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

  /** テスト用：その人の HP を変える */
  setHp(id: string, hp: number): void {
    const sim = this.players.get(id);
    if (sim) sim.hp = hp;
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
    const gained = (deltaMs / 1000) * SIM_TICK_RATE;
    this.enemies.tick(deltaMs / 1000, this.targets(), this.walkable, (e, p) => {
      p.hp = this.combat.enemyHit(e, p.id);
    });
    for (const [id, sim] of this.players) {
      if (sim.hp <= 0) {
        // 倒れている間は入力を受け付けず、復活の時間が来たら王都で立ち上がる
        if (sim.queue.length > 0) sim.lastSeq = sim.queue[sim.queue.length - 1]!.seq;
        sim.queue.length = 0;
        if (tickDead(sim, deltaMs / 1000)) {
          const spot = spawnPoint(this.walkable);
          respawn(sim, spot.x, spot.z);
        }
        continue;
      }
      regenerate(sim, deltaMs / 1000);
      this.combat.tickSlash(id, sim, deltaMs / 1000);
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
      const learned = touchSteles(sim);
      if (learned) this.updates.steleLearned(id, learned);
    }
    for (const p of this.drops.tick(deltaMs / 1000, this.targets())) {
      this.players.get(p.playerId)?.progress.addItem(p.item, p.count);
      this.updates.inventoryChanged(p.playerId);
      this.pickups.push(p);
    }
  }

  /** 敵が狙える・アイテムを拾えるプレイヤーの一覧 */
  private targets(): Array<Picker & { hp: number }> {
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
