import {
  INPUT_BURST,
  MAX_INPUTS_PER_MESSAGE,
  MAX_QUEUED_INPUTS,
  sanitizeMoveInput,
  REGEN_IDLE_SEC,
  jobMaxMp,
  jobStats,
  withBuff,
  withEquipBonus,
  createMoveState,
  type CombatStats,
  type MoveInput,
  type MoveState,
  type PlayerSnapshot,
  type SkillId,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { spiritBits } from "./treeMageState.js";
import { createTreeSkillState, type TreeSkillState } from "./treeSkillState.js";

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
  /** 最後に使ったスキルの、スキルレベルでの威力の倍率（続けて斬る・撃つぶんにも使う） */
  skillScale: number;
  /** 斬り払いの、まだ斬っていない回数と、次に斬るまでの残り時間（秒） */
  slashHitsLeft: number;
  slashTimer: number;
  /** 残りの斬りが、通常攻撃のもの（剣闘士・盗賊）なら true。スキルのものなら false */
  slashAttack: boolean;
  /** 女神像の祈りの強化の残り時間（秒）。0 なら強化なし（保存しない） */
  blessLeft: number;
  /** 戦いの行進曲（聖職者）の強化の残り時間（秒）。0 なら強化なし（保存しない） */
  marchLeft: number;
  /** 毒の残り時間（秒）と、次に HP が減るまでの時間（秒）。0 なら毒ではない（保存しない） */
  poisonLeft: number;
  poisonTimer: number;
  /** スキルツリーのスキルの待ち時間と効き目（保存しない） */
  tree: TreeSkillState;
  /** レベル・経験値・持ち物 */
  progress: PlayerProgress;
}

/** 今の職業の強さに、装備が足す攻撃力・防御力と、効いている料理の効き目と、パッシブのスキルを足した強さ */
export function statsWithEquipment(progress: PlayerProgress): CombatStats {
  return progress.withPassives(withBuff(withEquipBonus(jobStats(progress.job, progress.level), progress.equipBonus()), progress.currentBuff()));
}

/** (x, z) に立つプレイヤーを作る（職業は progress の今の職業）。progress は保存されていた記録（なければ、はじめての人） */
export function createPlayerSim(x: number, z: number, progress = new PlayerProgress()): PlayerSim {
  const stats = statsWithEquipment(progress);
  return {
    move: createMoveState(x, z, jobMaxMp(progress.job)),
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
    skillScale: 1,
    slashHitsLeft: 0,
    slashTimer: 0,
    slashAttack: false,
    blessLeft: 0,
    marchLeft: 0,
    poisonLeft: 0,
    poisonTimer: 0,
    tree: createTreeSkillState(),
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
    maxMp: jobMaxMp(progress.job),
    slashCooldownLeft: move.slashCooldownLeft,
    thrustCooldownLeft: move.thrustCooldownLeft,
    speed: move.speed,
    dashTime: move.dashTime,
    slowLeft: move.slowLeft,
    holdLeft: move.holdLeft,
    hp,
    maxHp: stats.maxHp,
    respawnLeft: sim.respawnLeft,
    poison: Math.ceil(sim.poisonLeft),
    march: Math.ceil(sim.marchLeft),
    stealth: Math.ceil(sim.tree.rogue.stealthLeft),
    spirit: spiritBits(sim.tree.mage),
    playLeft: move.playLeft,
    job: progress.job,
    weaponTier: progress.weaponTier(),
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

/**
 * 転職したあとの、強さ・HP・MP・スキルの待ち時間を整える（記録の職業と装備は変え終わっているものとする）。
 * HP は割合を保ち、MP は新しい職業の最大値まで満たす。スキルは別のものになるので、待ち時間は消す
 */
export function applyJobChange(sim: PlayerSim): void {
  const oldMax = sim.stats.maxHp;
  sim.stats = statsWithEquipment(sim.progress);
  sim.hp = Math.min(sim.stats.maxHp, Math.max(1, Math.round((sim.hp / oldMax) * sim.stats.maxHp)));
  sim.hpFrac = 0;
  sim.move.mp = jobMaxMp(sim.progress.job);
  sim.move.slashCooldownLeft = 0;
  sim.move.thrustCooldownLeft = 0;
  sim.move.attackCooldownLeft = 0;
  sim.slashHitsLeft = 0;
  sim.slashTimer = 0;
}
