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
  SWORDSMAN_STATS,
  calcDamage,
  createMoveState,
  isInAttackFan,
  isWalkable,
  sanitizeMoveInput,
  stepMovement,
  tryStartAttack,
  type CombatStats,
  type EnemySnapshot,
  type HitEvent,
  type MoveInput,
  type MoveState,
  type PlayerSnapshot,
} from "@mmorpg/shared";
import { Enemies } from "./enemies.js";

/** server だけが持つ1人ぶんの情報 */
interface PlayerSim {
  move: MoveState;
  /** まだ処理していない入力 */
  queue: Array<MoveInput & { seq: number }>;
  /** 最後に受け取った入力の seq（古い・重複した入力を捨てるため） */
  lastReceivedSeq: number;
  /** 最後に処理した入力の seq（client の補正に使う） */
  lastSeq: number;
  /** 処理してよい入力の数。時間とともに増える（速く動きすぎるのを防ぐ） */
  tokens: number;
  stats: CombatStats;
  hp: number;
  /** これまでに通常攻撃をした回数 */
  attackCount: number;
}

/**
 * 部屋の中の計算（通信には関わらない）。
 * client から受け取った入力をためておき、tick ごとに shared の移動計算で進める。
 * 通常攻撃の当たり判定とダメージもここで決める。
 */
export class WorldSim {
  private players = new Map<string, PlayerSim>();
  readonly enemies = new Enemies();
  /** 前回 takeHits() を呼んでから当たった攻撃 */
  private hits: HitEvent[] = [];

  /** @param heights 地形の高さデータ（入れない場所の判定に使う） */
  constructor(private heights: Float32Array) {}

  private walkable = (x: number, z: number): boolean => isWalkable(this.heights, x, z);

  get size(): number {
    return this.players.size;
  }

  has(id: string): boolean {
    return this.players.has(id);
  }

  /**
   * 王都の出現位置のまわりに、少しずらして置く（入れない場所なら中心に置く）。
   * at はテストで場所を決めたいときだけ使う
   */
  addPlayer(id: string, at?: { x: number; z: number }): void {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * SPAWN_RADIUS;
    let x = SPAWN_X + Math.cos(angle) * r;
    let z = SPAWN_Z + Math.sin(angle) * r;
    if (!this.walkable(x, z)) {
      x = SPAWN_X;
      z = SPAWN_Z;
    }
    if (at) {
      x = at.x;
      z = at.z;
    }
    const move = createMoveState(x, z);
    const stats = SWORDSMAN_STATS;
    this.players.set(id, {
      move,
      queue: [],
      lastReceivedSeq: 0,
      lastSeq: 0,
      tokens: INPUT_BURST,
      stats,
      hp: stats.maxHp,
      attackCount: 0,
    });
  }

  removePlayer(id: string): void {
    this.players.delete(id);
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
    const gained = (deltaMs / 1000) * SIM_TICK_RATE;
    this.enemies.tick(deltaMs / 1000);
    for (const [id, sim] of this.players) {
      sim.tokens = Math.min(INPUT_BURST, sim.tokens + gained);
      // 入力はまとめて届くが、ふだんは1回に1つずつ進めて動きを滑らかにする
      let steps = sim.queue.length > INPUT_CATCHUP_QUEUE ? 2 : 1;
      while (steps > 0 && sim.tokens >= 1 && sim.queue.length > 0) {
        const input = sim.queue.shift()!;
        stepMovement(sim.move, input, SIM_DT, this.walkable);
        if (input.attack) this.attack(id, sim);
        sim.tokens -= 1;
        sim.lastSeq = input.seq;
        steps--;
      }
    }
  }

  /** 通常攻撃（client と同じ式で向きを補正し、扇形に入った敵すべてにダメージを与える） */
  private attack(id: string, sim: PlayerSim): void {
    if (!tryStartAttack(sim.move, this.enemies.alive())) return;
    sim.attackCount++;
    const { x, z, facing } = sim.move;
    for (const enemy of [...this.enemies.alive()]) {
      if (!isInAttackFan(x, z, facing, enemy)) continue;
      const damage = calcDamage(sim.stats.attack, "none", enemy.stats);
      this.enemies.damage(enemy, damage);
      this.hits.push({ attackerId: id, targetId: enemy.id, damage, hp: enemy.hp });
    }
  }

  /** 前回呼んでから当たった攻撃を取り出す（配信のたびに呼ぶ） */
  takeHits(): HitEvent[] {
    const hits = this.hits;
    this.hits = [];
    return hits;
  }

  enemySnapshot(): EnemySnapshot[] {
    return this.enemies.snapshot();
  }

  /** 全員の今の状態 */
  snapshot(): PlayerSnapshot[] {
    const list: PlayerSnapshot[] = [];
    for (const [id, { move, lastSeq, hp, stats, attackCount }] of this.players) {
      list.push({
        id,
        x: move.x,
        z: move.z,
        facing: move.facing,
        dodgeTimeLeft: move.dodgeTimeLeft,
        dodgeCooldownLeft: move.dodgeCooldownLeft,
        dodgeDirX: move.dodgeDirX,
        dodgeDirZ: move.dodgeDirZ,
        attackCooldownLeft: move.attackCooldownLeft,
        attackCount,
        hp,
        maxHp: stats.maxHp,
        lastSeq,
      });
    }
    return list;
  }
}
