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
  SKILL_DEFS,
  SLASH_HITS,
  SLASH_HIT_INTERVAL,
  SWORDSMAN_MAX_MP,
  SWORDSMAN_STATS,
  calcDamage,
  createMoveState,
  isInAttackFan,
  isWalkable,
  sanitizeMoveInput,
  stepMovement,
  tryStartAttack,
  tryStartSkill,
  type CombatStats,
  type EnemySnapshot,
  type HitEvent,
  type MoveInput,
  type MoveState,
  type PlayerSnapshot,
  type SkillId,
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
  /** これまでにスキルを使った回数と、最後に使ったスキル */
  skillCount: number;
  lastSkill: SkillId;
  /** 斬り払いの、まだ斬っていない回数と、次に斬るまでの残り時間（秒） */
  slashHitsLeft: number;
  slashTimer: number;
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
      skillCount: 0,
      lastSkill: 1,
      slashHitsLeft: 0,
      slashTimer: 0,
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
      if (!isInAttackFan(x, z, facing, enemy, def.range, def.arcDeg)) continue;
      const damage = calcDamage(sim.stats.attack * def.power, "none", enemy.stats);
      this.enemies.damage(enemy, damage);
      this.hits.push({ attackerId: id, targetId: enemy.id, damage, hp: enemy.hp });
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
    for (const [id, { move, lastSeq, hp, stats, attackCount, skillCount, lastSkill }] of this.players) {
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
        skillCount,
        lastSkill,
        mp: move.mp,
        maxMp: SWORDSMAN_MAX_MP,
        slashCooldownLeft: move.slashCooldownLeft,
        thrustCooldownLeft: move.thrustCooldownLeft,
        hp,
        maxHp: stats.maxHp,
        lastSeq,
      });
    }
    return list;
  }
}
