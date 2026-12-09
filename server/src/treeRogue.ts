import {
  AGILITY_SEC,
  AIMED_ARC_DEG,
  AIMED_POWERS,
  AIMED_RANGE,
  BACKSTAB_ARC_DEG,
  BEAST_KINDS,
  CHARGE_MAX_STAGE,
  CRIT_BASE_MULT,
  DANCE_HITS,
  DANCE_HIT_INTERVAL,
  DANCE_POWER,
  DANCE_RANGE,
  EAGLE_DIST_UNIT,
  ENEMY_POISON_POWER,
  ENEMY_POISON_SEC,
  ENEMY_POISON_TICK_SEC,
  FOCUS_FULL_SEC,
  FOCUS_MOVE_EPS,
  GALE_POWER,
  GALE_WIDTH,
  POISON_BLADE_SEC,
  RHYTHM_MAX,
  RHYTHM_SEC,
  SPREAD_ARROWS,
  SPREAD_ARROW_ARC_DEG,
  SPREAD_POWER,
  SPREAD_RANGE,
  SPREAD_STEP_DEG,
  STEALTH_SEC,
  STEALTH_SEC_PER_LEVEL,
  STEALTH_STRIKE_MULT,
  STEALTH_STRIKE_PER_LEVEL,
  STEALTH_STRIKE_SEC,
  TRAP_LIFE_SEC,
  TRAP_MAX,
  TRAP_POWER,
  TRAP_RADIUS,
  TRAP_ROOT_SEC,
  WEAK_CRIT_MULT,
  WEAK_SHOT_POWER,
  WEAK_SHOT_RANGE,
  WILD_TRAP_BONUS,
  statCritChance,
  buffCrit,
  angleDiff,
  isInAttackFan,
  sanitizeCharge,
  skillPowerScale,
  type ExtSkillId,
} from "@mmorpg/shared";
import type { EnemySim } from "./enemies.js";
import type { PlayerSim } from "./playerSim.js";
import type { HitOptions, TreeSkillHost } from "./treeSkills.js";

/** 盗賊・狩人のスキルの動きと、戦いの効果（判定とダメージは server）。状態は sim.tree.rogue */
export class RogueSkills {
  constructor(private host: TreeSkillHost) {}

  /** 盗賊・狩人のスキルなら使って true を返す（待ち時間は呼ぶ側が入れた）。from は使う前の位置 */
  cast(id: string, sim: PlayerSim, ext: ExtSkillId, level: number, charge: number, from: { x: number; z: number }): boolean {
    const r = sim.tree.rogue;
    const scale = skillPowerScale(level);
    switch (ext) {
      case "stealth":
        r.stealthLeft = STEALTH_SEC + STEALTH_SEC_PER_LEVEL * (level - 1) + sim.progress.passive("shadow");
        r.stealthStrike = STEALTH_STRIKE_MULT + STEALTH_STRIKE_PER_LEVEL * (level - 1);
        return true;
      case "poison_blade":
        r.poisonBladeLeft = POISON_BLADE_SEC;
        r.poisonBladeScale = scale;
        return true;
      case "dance":
        this.around(id, sim, DANCE_POWER * scale, DANCE_RANGE, "wind");
        r.danceHitsLeft = DANCE_HITS - 1;
        r.danceTimer = DANCE_HIT_INTERVAL;
        r.danceScale = scale;
        return true;
      case "gale":
        this.gale(id, sim, GALE_POWER * scale, from);
        return true;
      case "aimed_shot":
        this.line(id, sim, AIMED_POWERS[sanitizeCharge(charge, CHARGE_MAX_STAGE)]! * scale, AIMED_RANGE, {});
        return true;
      case "weak_shot":
        this.line(id, sim, WEAK_SHOT_POWER * scale, WEAK_SHOT_RANGE, { critOnWeak: true });
        return true;
      case "spread_shot":
        this.spread(id, sim, SPREAD_POWER * scale);
        return true;
      case "trap":
        this.placeTrap(sim, TRAP_POWER * scale * (1 + sim.progress.passive("wild")));
        return true;
      default:
        return false;
    }
  }

  /** スキルや攻撃を始めたとき：隠密が解け、最初の一撃が大きくなる。skill が true なら舞の拍子もたまる */
  onAct(sim: PlayerSim, skill: boolean): void {
    const r = sim.tree.rogue;
    if (r.stealthLeft > 0) {
      r.stealthLeft = 0;
      r.strikeLeft = STEALTH_STRIKE_SEC;
      r.strikeMult = r.stealthStrike;
    }
    if (skill) {
      r.rhythmStacks = Math.min(RHYTHM_MAX, r.rhythmStacks + 1);
      r.rhythmLeft = RHYTHM_SEC;
    }
  }

  /** 攻撃を受けたら隠密が解ける */
  onDamaged(sim: PlayerSim): void {
    sim.tree.rogue.stealthLeft = 0;
  }

  /** 隠密中か（敵に狙われない） */
  isHidden(sim: PlayerSim): boolean {
    return sim.tree.rogue.stealthLeft > 0;
  }

  /** 攻撃力にかかる倍率（隠密の一撃・舞の拍子） */
  attackMult(sim: PlayerSim): number {
    const r = sim.tree.rogue;
    let m = r.strikeLeft > 0 ? r.strikeMult : 1;
    if (r.rhythmStacks > 0) m *= 1 + sim.progress.passive("rhythm") * r.rhythmStacks;
    return m;
  }

  /** 通常攻撃の待ち時間にかける倍率（軽業。小さいほど速い） */
  attackCooldownMult(sim: PlayerSim): number {
    return sim.tree.rogue.agilityLeft > 0 ? Math.max(0.3, 1 - sim.progress.passive("agility")) : 1;
  }

  /**
   * 敵に当てるときの倍率（遠い敵・獣・会心）と、会心だったか。毒のダメージ（dot）には乗せない。
   * 会心は、器用の会心率と、背後からの急所狙い・じっとしている集中・弱点射抜きの弱点
   */
  hitMult(sim: PlayerSim, enemy: EnemySim, weak: boolean, opts: HitOptions): { mult: number; crit: boolean } {
    if (opts.dot) return { mult: 1, crit: false };
    const r = sim.tree.rogue;
    const p = sim.progress;
    const dist = Math.hypot(enemy.x - sim.move.x, enemy.z - sim.move.z);
    let m = 1 + (p.passive("eagle") * dist) / EAGLE_DIST_UNIT;
    if (BEAST_KINDS.includes(enemy.kind)) m *= 1 + p.passive("beast");
    let chance = statCritChance(p.statsNow()) + buffCrit(p.currentBuff());
    if (p.passive("backstab") > 0 && this.behind(sim, enemy)) chance += p.passive("backstab");
    chance += p.passive("focus") * Math.min(1, r.stillSec / FOCUS_FULL_SEC);
    if (opts.critOnWeak && weak) return { mult: m * WEAK_CRIT_MULT, crit: true };
    if (chance > 0 && this.host.rng() < chance) return { mult: m * CRIT_BASE_MULT, crit: true };
    return { mult: m, crit: false };
  }

  /** 当てたあと：毒刃の間は、生きている敵を毒にする */
  afterHit(id: string, sim: PlayerSim, enemy: EnemySim, opts: HitOptions): void {
    if (opts.dot || enemy.hp <= 0 || sim.tree.rogue.poisonBladeLeft <= 0) return;
    if (enemy.poisonLeft <= 0) enemy.poisonTimer = ENEMY_POISON_TICK_SEC;
    enemy.poisonLeft = ENEMY_POISON_SEC;
    enemy.poisonScale = sim.tree.rogue.poisonBladeScale;
    enemy.poisonOwner = id;
  }

  /** 時間を進める（tick ごと） */
  tick(id: string, sim: PlayerSim, dt: number): void {
    const r = sim.tree.rogue;
    r.stealthLeft = Math.max(0, r.stealthLeft - dt);
    r.strikeLeft = Math.max(0, r.strikeLeft - dt);
    r.poisonBladeLeft = Math.max(0, r.poisonBladeLeft - dt);
    r.rhythmLeft = Math.max(0, r.rhythmLeft - dt);
    if (r.rhythmLeft <= 0) r.rhythmStacks = 0;
    // 軽業：回避している間と、終わってから少しのあいだ
    if (sim.move.dodgeTimeLeft > 0) r.agilityLeft = AGILITY_SEC + sim.move.dodgeTimeLeft;
    else r.agilityLeft = Math.max(0, r.agilityLeft - dt);
    // 集中：動くと戻る
    const moved = Math.abs(sim.move.x - r.lastX) + Math.abs(sim.move.z - r.lastZ);
    r.stillSec = moved > FOCUS_MOVE_EPS ? 0 : r.stillSec + dt;
    r.lastX = sim.move.x;
    r.lastZ = sim.move.z;
    if (r.danceHitsLeft > 0) {
      r.danceTimer -= dt;
      if (r.danceTimer <= 0) {
        r.danceHitsLeft--;
        r.danceTimer += DANCE_HIT_INTERVAL;
        this.around(id, sim, DANCE_POWER * r.danceScale, DANCE_RANGE, "wind");
      }
    }
    this.tickTraps(id, sim, dt);
    this.tickPoison(id, sim, dt);
  }

  /** 周囲の敵すべてに当てる */
  private around(id: string, sim: PlayerSim, power: number, range: number, element: "wind"): void {
    const { x, z } = sim.move;
    for (const enemy of [...this.host.enemies.alive()]) {
      if (Math.hypot(enemy.x - x, enemy.z - z) - enemy.radius <= range) this.host.hit(id, sim, enemy, power, element, true);
    }
  }

  /** 疾風斬：駆け抜けた道（from から今の位置まで、幅 GALE_WIDTH）の敵すべてに当てる */
  private gale(id: string, sim: PlayerSim, power: number, from: { x: number; z: number }): void {
    const { x, z } = sim.move;
    const len = Math.hypot(x - from.x, z - from.z);
    const dx = len > 1e-6 ? (x - from.x) / len : Math.sin(sim.move.facing);
    const dz = len > 1e-6 ? (z - from.z) / len : Math.cos(sim.move.facing);
    for (const enemy of [...this.host.enemies.alive()]) {
      const ax = enemy.x - from.x;
      const az = enemy.z - from.z;
      const along = Math.max(0, Math.min(len, ax * dx + az * dz));
      if (Math.hypot(ax - dx * along, az - dz * along) - enemy.radius <= GALE_WIDTH) this.host.hit(id, sim, enemy, power, "wind", true);
    }
  }

  /** 向いている方の細い線の上で、一番近い1体に当てる（射程は鷹の目で伸びる） */
  private line(id: string, sim: PlayerSim, power: number, range: number, opts: HitOptions): void {
    const { x, z, facing } = sim.move;
    const reach = range * (1 + sim.progress.passive("eagle"));
    let best: EnemySim | null = null;
    let bestDist = Infinity;
    for (const enemy of this.host.enemies.alive()) {
      if (!isInAttackFan(x, z, facing, enemy, reach, AIMED_ARC_DEG)) continue;
      const d = Math.hypot(enemy.x - x, enemy.z - z);
      if (d < bestDist) {
        best = enemy;
        bestDist = d;
      }
    }
    if (best) this.host.hit(id, sim, best, power, "none", false, opts);
  }

  /** 拡散射撃：扇形に並んだ矢1本ずつが、その先にいる敵に当たる */
  private spread(id: string, sim: PlayerSim, power: number): void {
    const { x, z, facing } = sim.move;
    const reach = SPREAD_RANGE * (1 + sim.progress.passive("eagle"));
    const mid = (SPREAD_ARROWS - 1) / 2;
    for (let i = 0; i < SPREAD_ARROWS; i++) {
      const dir = facing + ((i - mid) * SPREAD_STEP_DEG * Math.PI) / 180;
      for (const enemy of [...this.host.enemies.alive()]) {
        if (isInAttackFan(x, z, dir, enemy, reach, SPREAD_ARROW_ARC_DEG)) this.host.hit(id, sim, enemy, power, "none");
      }
    }
  }

  private placeTrap(sim: PlayerSim, scale: number): void {
    const r = sim.tree.rogue;
    const max = TRAP_MAX + (sim.progress.passive("wild") > 0 ? WILD_TRAP_BONUS : 0);
    while (r.traps.length >= max) r.traps.shift();
    r.traps.push({ x: sim.move.x, z: sim.move.z, scale, left: TRAP_LIFE_SEC });
  }

  /** 罠を踏んだ敵は、動けなくなり、地属性のダメージを受ける（罠は消える） */
  private tickTraps(id: string, sim: PlayerSim, dt: number): void {
    const r = sim.tree.rogue;
    if (r.traps.length === 0) return;
    r.traps = r.traps.filter((trap) => {
      trap.left -= dt;
      if (trap.left <= 0) return false;
      const victims = [...this.host.enemies.alive()].filter((e) => e.hp > 0 && Math.hypot(e.x - trap.x, e.z - trap.z) - e.radius <= TRAP_RADIUS);
      if (victims.length === 0) return true;
      for (const e of victims) {
        this.host.hit(id, sim, e, TRAP_POWER * trap.scale, "earth", true);
        e.rootLeft = Math.max(e.rootLeft, TRAP_ROOT_SEC);
      }
      return false;
    });
  }

  /** 毒にした敵を、決まった間隔で削る（防御は無視） */
  private tickPoison(id: string, sim: PlayerSim, dt: number): void {
    for (const e of [...this.host.enemies.alive()]) {
      if (e.poisonOwner !== id || e.poisonLeft <= 0) continue;
      e.poisonLeft = Math.max(0, e.poisonLeft - dt);
      e.poisonTimer -= dt;
      if (e.poisonTimer <= 0) {
        e.poisonTimer += ENEMY_POISON_TICK_SEC;
        this.host.hit(id, sim, e, ENEMY_POISON_POWER * e.poisonScale, "none", false, { ignoreDefense: 1, dot: true });
      }
      if (e.poisonLeft <= 0) e.poisonOwner = null;
    }
  }

  /** 敵の背後（敵の向きの反対側の広い扇形）から攻撃しているか */
  private behind(sim: PlayerSim, enemy: EnemySim): boolean {
    const to = Math.atan2(sim.move.x - enemy.x, sim.move.z - enemy.z);
    return angleDiff(enemy.facing + Math.PI, to) <= (BACKSTAB_ARC_DEG * Math.PI) / 360;
  }
}
