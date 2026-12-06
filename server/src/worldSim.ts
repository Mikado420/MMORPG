import {
  INPUT_BURST,
  INPUT_CATCHUP_QUEUE,
  MAX_INPUTS_PER_MESSAGE,
  MAX_QUEUED_INPUTS,
  SIM_DT,
  SIM_TICK_RATE,
  SPAWN_RADIUS,
  SPAWN_X,
  SPAWN_Z,
  ENHANCE_RANGE_SLACK,
  NPCS,
  NPC_CONFIG,
  PLAZA_X,
  PLAZA_Z,
  SKILL_DEFS,
  SLASH_HITS,
  SLASH_HIT_INTERVAL,
  calcDamage,
  enemyExp,
  isInAttackFan,
  isWalkable,
  sanitizeMoveInput,
  stepMovement,
  tryStartAttack,
  tryStartSkill,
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
  type SkillId,
} from "@mmorpg/shared";
import { CraftSessions } from "./craftSession.js";
import { Drops, type Picker } from "./drops.js";
import { Enemies, type EnemySim } from "./enemies.js";
import { PlayerProgress } from "./playerProgress.js";
import { markCombat, regenerate, respawn, tickDead } from "./playerVitals.js";
import { createPlayerSim, playerSnapshot, statsWithEquipment, type PlayerSim } from "./playerSim.js";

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
  /** 前回 takeHits()・takePickups() を呼んでから当たった攻撃と、拾われたアイテム */
  private hits: HitEvent[] = [];
  private pickups: PickupEvent[] = [];
  /** 持ち物が変わったプレイヤー（本人に一覧を送り直す） */
  private inventoryDirty = new Set<string>();
  /** 装備が変わったプレイヤー（本人に装備を送り直す） */
  private equipmentDirty = new Set<string>();
  private rng: () => number;
  private crafts: CraftSessions;
  /** 入室・退室・名前の変更があった（全員に名前の一覧を送り直す） */
  private namesDirty = false;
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
    const spot = at ?? this.spawnPoint();
    this.players.set(id, createPlayerSim(spot.x, spot.z, progress));
    this.inventoryDirty.add(id);
    this.equipmentDirty.add(id);
    this.namesDirty = true;
  }

  /** 王都の出現位置のまわりのどこか（入れない場所なら中心） */
  private spawnPoint(): { x: number; z: number } {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * SPAWN_RADIUS;
    let x = SPAWN_X + Math.cos(angle) * r;
    let z = SPAWN_Z + Math.sin(angle) * r;
    if (!this.walkable(x, z)) {
      x = SPAWN_X;
      z = SPAWN_Z;
    }
    return { x, z };
  }

  removePlayer(id: string): void {
    if (!this.players.delete(id)) return;
    this.inventoryDirty.delete(id);
    this.equipmentDirty.delete(id);
    this.crafts.cancel(id);
    this.namesDirty = true;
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
      this.inventoryDirty.add(id);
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
      this.inventoryDirty.add(id);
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
    this.equipmentDirty.add(id);
  }

  /** 前回呼んでから装備が変わった人と、その装備を取り出す */
  takeEquipmentUpdates(): Array<[string, EquipmentView]> {
    const list: Array<[string, EquipmentView]> = [];
    for (const id of this.equipmentDirty) {
      const sim = this.players.get(id);
      if (sim) list.push([id, sim.progress.equipmentView()]);
    }
    this.equipmentDirty.clear();
    return list;
  }

  /** 名前を変える（確かめ済みの名前を渡す） */
  rename(id: string, name: string): void {
    const progress = this.players.get(id)?.progress;
    if (!progress || progress.name === name) return;
    progress.rename(name);
    this.namesDirty = true;
  }

  /** 入室・退室・名前の変更があれば、全員の名前の一覧を返す（なければ null） */
  takeNamesUpdate(): Array<{ id: string; name: string }> | null {
    if (!this.namesDirty) return null;
    this.namesDirty = false;
    return [...this.players].map(([id, sim]) => ({ id, name: sim.progress.name }));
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
    if (!sim || !Array.isArray(raw) || raw.length > MAX_INPUTS_PER_MESSAGE) return;
    for (const item of raw) {
      const seq = (item as { seq?: unknown } | null)?.seq;
      if (typeof seq !== "number" || !Number.isInteger(seq) || seq <= sim.lastReceivedSeq) continue;
      const input = sanitizeMoveInput(item);
      if (!input) continue;
      sim.lastReceivedSeq = seq;
      sim.queue.push({ ...input, seq });
    }
    // ためすぎたら古いものから捨てる（client はあとで正しい位置に直される）
    if (sim.queue.length > MAX_QUEUED_INPUTS) {
      sim.queue.splice(0, sim.queue.length - MAX_QUEUED_INPUTS);
    }
  }

  /** 決まった間隔で呼び、たまった入力を処理する */
  tick(deltaMs: number): void {
    this.tickCount++;
    const gained = (deltaMs / 1000) * SIM_TICK_RATE;
    this.enemies.tick(deltaMs / 1000, this.targets(), this.walkable, (e, p) => {
      p.hp = this.enemyHit(e, p.id);
    });
    for (const [id, sim] of this.players) {
      if (sim.hp <= 0) {
        // 倒れている間は入力を受け付けず、復活の時間が来たら王都で立ち上がる
        if (sim.queue.length > 0) sim.lastSeq = sim.queue[sim.queue.length - 1]!.seq;
        sim.queue.length = 0;
        if (tickDead(sim, deltaMs / 1000)) {
          const spot = this.spawnPoint();
          respawn(sim, spot.x, spot.z);
        }
        continue;
      }
      regenerate(sim, deltaMs / 1000);
      if (sim.slashHitsLeft > 0) {
        sim.slashTimer -= deltaMs / 1000;
        if (sim.slashTimer <= 0) {
          sim.slashHitsLeft--;
          sim.slashTimer += SLASH_HIT_INTERVAL;
          this.skillHit(id, sim, 1);
        }
      }
      sim.tokens = Math.min(INPUT_BURST, sim.tokens + gained);
      // 入力はまとめて届くが、ふだんは1回に1つずつ進めて動きを滑らかにする
      let steps = sim.queue.length > INPUT_CATCHUP_QUEUE ? 2 : 1;
      while (steps > 0 && sim.tokens >= 1 && sim.queue.length > 0) {
        const input = sim.queue.shift()!;
        stepMovement(sim.move, input, SIM_DT, this.walkable);
        if (input.skill === 1 || input.skill === 2) this.skill(id, sim, input.skill);
        if (input.attack) this.attack(id, sim);
        sim.tokens -= 1;
        sim.lastSeq = input.seq;
        steps--;
      }
    }
    for (const p of this.drops.tick(deltaMs / 1000, this.targets())) {
      this.players.get(p.playerId)?.progress.addItem(p.item, p.count);
      this.inventoryDirty.add(p.playerId);
      this.pickups.push(p);
    }
  }

  /** 敵が狙える・アイテムを拾えるプレイヤーの一覧 */
  private targets(): Array<Picker & { hp: number }> {
    const list: Array<Picker & { hp: number }> = [];
    for (const [id, { move, hp }] of this.players) list.push({ id, x: move.x, z: move.z, hp });
    return list;
  }

  /** 敵の体当たり・突進がプレイヤーに当たった。当たったあとの HP を返す */
  private enemyHit(enemy: EnemySim, playerId: string): number {
    const sim = this.players.get(playerId);
    if (!sim) return 0;
    const damage = calcDamage(enemy.stats.attack * enemy.def.power, enemy.stats.element, sim.stats);
    sim.hp = Math.max(0, sim.hp - damage);
    markCombat(sim);
    this.hits.push({ attackerId: enemy.id, targetId: playerId, damage, hp: sim.hp });
    return sim.hp;
  }

  /** プレイヤーの攻撃1回ぶんを敵に当てる。倒したら、アイテムを落とし、経験値を配る */
  private hitEnemy(id: string, sim: PlayerSim, enemy: EnemySim, power: number): void {
    const damage = calcDamage(sim.stats.attack * power, "none", enemy.stats);
    const killed = this.enemies.damage(enemy, damage, id);
    markCombat(sim);
    this.hits.push({ attackerId: id, targetId: enemy.id, damage, hp: enemy.hp });
    if (!killed) return;
    this.drops.spawn(enemy.x, enemy.z, enemy.def.drops);
    // ダメージを与えた全員に経験値を配る
    const exp = enemyExp(enemy.kind, enemy.level);
    for (const pid of enemy.attackers) this.players.get(pid)?.progress.gainExp(exp);
  }

  /** スキル（MP・待ち時間の判定と、踏み込みの移動は client と同じ式。当たりとダメージは server が決める） */
  private skill(id: string, sim: PlayerSim, skill: SkillId): void {
    if (!tryStartSkill(sim.move, skill, this.enemies.alive(), this.walkable)) return;
    sim.skillCount++;
    sim.lastSkill = skill;
    this.skillHit(id, sim, skill);
    if (skill === 1) {
      sim.slashHitsLeft = SLASH_HITS - 1;
      sim.slashTimer = SLASH_HIT_INTERVAL;
    }
  }

  /** スキルの1回ぶんの斬り。扇形に入った敵すべてにダメージを与える */
  private skillHit(id: string, sim: PlayerSim, skill: SkillId): void {
    const def = SKILL_DEFS[skill];
    const { x, z, facing } = sim.move;
    for (const enemy of [...this.enemies.alive()]) {
      if (isInAttackFan(x, z, facing, enemy, def.range, def.arcDeg)) this.hitEnemy(id, sim, enemy, def.power);
    }
  }

  /** 通常攻撃（client と同じ式で向きを補正し、扇形に入った敵すべてにダメージを与える） */
  private attack(id: string, sim: PlayerSim): void {
    if (!tryStartAttack(sim.move, this.enemies.alive())) return;
    sim.attackCount++;
    const { x, z, facing } = sim.move;
    for (const enemy of [...this.enemies.alive()]) {
      if (isInAttackFan(x, z, facing, enemy)) this.hitEnemy(id, sim, enemy, 1);
    }
  }

  /** 前回呼んでから当たった攻撃を取り出す（配信のたびに呼ぶ） */
  takeHits(): HitEvent[] {
    const hits = this.hits;
    this.hits = [];
    return hits;
  }

  /** 前回呼んでから拾われたアイテムを取り出す（配信のたびに呼ぶ） */
  takePickups(): PickupEvent[] {
    const pickups = this.pickups;
    this.pickups = [];
    return pickups;
  }

  /** 前回呼んでから持ち物が変わった人と、その持ち物の一覧を取り出す */
  takeInventoryUpdates(): Array<[string, InventoryEntry[]]> {
    const list: Array<[string, InventoryEntry[]]> = [];
    for (const id of this.inventoryDirty) {
      const sim = this.players.get(id);
      if (sim) list.push([id, sim.progress.inventory()]);
    }
    this.inventoryDirty.clear();
    return list;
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
