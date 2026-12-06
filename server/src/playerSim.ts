import {
  INPUT_BURST,
  MAX_INPUTS_PER_MESSAGE,
  MAX_QUEUED_INPUTS,
  sanitizeMoveInput,
  REGEN_IDLE_SEC,
  SWORDSMAN_MAX_MP,
  SWORDSMAN_STATS,
  withEquipBonus,
  createMoveState,
  type CombatStats,
  type MoveInput,
  type MoveState,
  type PlayerSnapshot,
  type SkillId,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";

/** server だけが持つ1人ぶんの情報 */
export interface PlayerSim {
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
  /** 戦っていない時間（秒）。攻撃を当てた・受けたら 0 に戻る */
  idleSec: number;
  /** 回復で、まだ HP に足していない小数ぶん */
  hpFrac: number;
  /** 倒れているとき、復活までの残り時間（秒）。0 なら生きている（または倒れた直後） */
  respawnLeft: number;
  /** これまでに通常攻撃をした回数 */
  attackCount: number;
  /** これまでにスキルを使った回数と、最後に使ったスキル */
  skillCount: number;
  lastSkill: SkillId;
  /** 斬り払いの、まだ斬っていない回数と、次に斬るまでの残り時間（秒） */
  slashHitsLeft: number;
  slashTimer: number;
  /** レベル・経験値・持ち物 */
  progress: PlayerProgress;
}

/** 職業の強さに、装備が足す攻撃力・防御力を足した強さ（今は剣士の強さが土台） */
export function statsWithEquipment(progress: PlayerProgress): CombatStats {
  return withEquipBonus(SWORDSMAN_STATS, progress.equipBonus());
}

/** (x, z) に立つ剣士を作る。progress は保存されていた記録（なければ、はじめての人） */
export function createPlayerSim(x: number, z: number, progress = new PlayerProgress()): PlayerSim {
  const stats = statsWithEquipment(progress);
  return {
    move: createMoveState(x, z),
    queue: [],
    lastReceivedSeq: 0,
    lastSeq: 0,
    tokens: INPUT_BURST,
    stats,
    hp: stats.maxHp,
    idleSec: REGEN_IDLE_SEC,
    hpFrac: 0,
    respawnLeft: 0,
    attackCount: 0,
    skillCount: 0,
    lastSkill: 1,
    slashHitsLeft: 0,
    slashTimer: 0,
    progress,
  };
}

/** 全員に配る形に直す */
export function playerSnapshot(id: string, sim: PlayerSim): PlayerSnapshot {
  const { move, lastSeq, hp, stats, attackCount, skillCount, lastSkill, progress } = sim;
  return {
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
    respawnLeft: sim.respawnLeft,
    level: progress.level,
    exp: progress.exp,
    lastSeq,
  };
}

/** client から届いた入力の配列を、処理待ちに足す。おかしなもの・古いものは捨てる */
export function queueInputs(sim: PlayerSim, raw: unknown): void {
  if (!Array.isArray(raw) || raw.length > MAX_INPUTS_PER_MESSAGE) return;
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
