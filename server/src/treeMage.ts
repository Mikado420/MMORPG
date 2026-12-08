import {
  ATTUNE_MP_PER_SEC_PER_UNIT,
  CASTCUT_MAX,
  EARTH_SPIRIT_HP_RATIO,
  EARTH_SPIRIT_HP_RATIO_PER_LEVEL,
  EARTH_SPIRIT_SEC,
  EARTH_SPIRIT_SEC_PER_LEVEL,
  EARTH_SPIRIT_TAUNT_INTERVAL,
  EARTH_SPIRIT_TAUNT_RADIUS,
  FIRE_SPIRIT_INTERVAL,
  FIRE_SPIRIT_POWER,
  FIRE_SPIRIT_RANGE,
  FIRE_SPIRIT_SEC,
  FIRE_SPIRIT_SEC_PER_LEVEL,
  WATER_LANCE_POWER,
  WATER_LANCE_RANGE,
  WATER_LANCE_SLOW_MULT,
  WATER_LANCE_SLOW_SEC,
  WATER_LANCE_WIDTH,
  inBlast,
  jobMaxMp,
  skillPowerScale,
  type ExtSkillId,
} from "@mmorpg/shared";
import type { EnemySim } from "./enemies.js";
import { taunt } from "./enemyAi.js";
import type { PlayerSim } from "./playerSim.js";
import type { TreeSkillHost } from "./treeSkills.js";

/** 魔道士のスキル（水槍・精霊）と、パッシブの戦いの効果（判定とダメージは server）。状態は sim.tree.mage */
export class MageSkills {
  constructor(private host: TreeSkillHost) {}

  /** 魔道士のスキルなら使って true を返す（待ち時間は呼ぶ側が入れた） */
  cast(id: string, sim: PlayerSim, ext: ExtSkillId, level: number): boolean {
    switch (ext) {
      case "water_lance":
        this.waterLance(id, sim, WATER_LANCE_POWER * skillPowerScale(level));
        return true;
      case "fire_spirit":
        this.summon(sim, "fire", FIRE_SPIRIT_SEC + FIRE_SPIRIT_SEC_PER_LEVEL * (level - 1), 0, level);
        return true;
      case "earth_spirit": {
        const hp = Math.round(sim.stats.maxHp * (EARTH_SPIRIT_HP_RATIO + EARTH_SPIRIT_HP_RATIO_PER_LEVEL * (level - 1)));
        this.summon(sim, "earth", EARTH_SPIRIT_SEC + EARTH_SPIRIT_SEC_PER_LEVEL * (level - 1), hp, level);
        return true;
      }
      default:
        return false;
    }
  }

  /** 前方の細い線（長方形）の中の敵すべてに水属性のダメージを与え、動きを遅くする */
  private waterLance(id: string, sim: PlayerSim, power: number): void {
    const { x, z, facing } = sim.move;
    const dx = Math.sin(facing);
    const dz = Math.cos(facing);
    for (const enemy of [...this.host.enemies.alive()]) {
      const ax = enemy.x - x;
      const az = enemy.z - z;
      const along = ax * dx + az * dz;
      if (along < 0 || along - enemy.radius > WATER_LANCE_RANGE) continue;
      if (Math.abs(ax * dz - az * dx) - enemy.radius > WATER_LANCE_WIDTH) continue;
      this.host.hit(id, sim, enemy, power, "water", true, { magic: true });
      if (enemy.hp > 0) {
        enemy.slowLeft = WATER_LANCE_SLOW_SEC;
        enemy.slowMult = WATER_LANCE_SLOW_MULT;
      }
    }
  }

  /** 精霊を呼ぶ（同じ種類は呼び直しになる）。精霊との絆で、攻撃力といる時間が上がる */
  private summon(sim: PlayerSim, kind: "fire" | "earth", sec: number, hp: number, level: number): void {
    const bond = 1 + sim.progress.passive("bond");
    const m = sim.tree.mage;
    m.spirits = m.spirits.filter((s) => s.kind !== kind);
    m.spirits.push({ kind, left: sec * bond, scale: skillPowerScale(level) * bond, timer: kind === "fire" ? FIRE_SPIRIT_INTERVAL : 0, hp });
  }

  /** 時間を進める（tick ごと）。精霊が攻撃し、消える条件（時間切れ・地の精霊の HP がなくなる）で消える */
  tick(id: string, sim: PlayerSim, dt: number): void {
    const m = sim.tree.mage;
    if (m.spirits.length === 0) return;
    const { x, z } = sim.move;
    for (const s of m.spirits) {
      s.left -= dt;
      s.timer -= dt;
      if (s.left <= 0 || s.timer > 0) continue;
      if (s.kind === "fire") {
        s.timer += FIRE_SPIRIT_INTERVAL;
        const near = this.nearest(x, z, FIRE_SPIRIT_RANGE);
        if (near) this.host.hit(id, sim, near, FIRE_SPIRIT_POWER * s.scale, "fire", false, { magic: true });
      } else {
        s.timer += EARTH_SPIRIT_TAUNT_INTERVAL;
        for (const enemy of inBlast(x, z, EARTH_SPIRIT_TAUNT_RADIUS, [...this.host.enemies.alive()])) taunt(enemy, id);
      }
    }
    m.spirits = m.spirits.filter((s) => s.left > 0 && (s.kind === "fire" || s.hp > 0));
    // 精霊同調：精霊がいる間、MP が早く戻る
    const attune = sim.progress.passive("attune");
    if (attune > 0 && m.spirits.length > 0) sim.move.mp = Math.min(jobMaxMp(sim.progress.job), sim.move.mp + attune * ATTUNE_MP_PER_SEC_PER_UNIT * dt);
  }

  private nearest(x: number, z: number, range: number): EnemySim | null {
    let best: EnemySim | null = null;
    let bestDist = Infinity;
    for (const enemy of this.host.enemies.alive()) {
      if (enemy.hp <= 0) continue;
      const d = Math.hypot(enemy.x - x, enemy.z - z);
      if (d - enemy.radius <= range && d < bestDist) {
        best = enemy;
        bestDist = d;
      }
    }
    return best;
  }

  /** 受けるダメージのうち、地の守護精霊が代わりに受けた分を引いた残りを返す（精霊の HP がなくなれば精霊は消える） */
  absorb(sim: PlayerSim, damage: number): number {
    const m = sim.tree.mage;
    const earth = m.spirits.find((s) => s.kind === "earth");
    if (!earth || damage <= 0) return damage;
    const taken = Math.min(earth.hp, damage);
    earth.hp -= taken;
    if (earth.hp <= 0) m.spirits = m.spirits.filter((s) => s !== earth);
    return damage - taken;
  }

  /** 受けるダメージにかかる倍率（精霊同調：精霊がいる間） */
  damageTakenMult(sim: PlayerSim): number {
    return sim.tree.mage.spirits.length > 0 ? Math.max(0.3, 1 - sim.progress.passive("attune")) : 1;
  }

  /** 通常攻撃の待ち時間にかける倍率（詠唱短縮。小さいほど速い） */
  attackCooldownMult(sim: PlayerSim): number {
    return Math.max(1 - CASTCUT_MAX, 1 - sim.progress.passive("castcut"));
  }
}
