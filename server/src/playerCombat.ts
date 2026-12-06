import {
  SKILL_DEFS,
  SLASH_HITS,
  SLASH_HIT_INTERVAL,
  calcDamage,
  enemyExp,
  isInAttackFan,
  tryStartAttack,
  tryStartSkill,
  type HitEvent,
  type SkillId,
  type WalkableFn,
} from "@mmorpg/shared";
import type { Drops } from "./drops.js";
import type { Enemies, EnemySim } from "./enemies.js";
import { markCombat } from "./playerVitals.js";
import type { PlayerSim } from "./playerSim.js";

/**
 * プレイヤーと敵の攻撃のやりとり（当たり判定・ダメージ・倒したときのドロップと経験値）。
 * 当たった攻撃は覚えておき、配信のたびに takeHits() で取り出す
 */
export class PlayerCombat {
  private hits: HitEvent[] = [];

  constructor(
    private enemies: Enemies,
    private drops: Drops,
    private walkable: WalkableFn,
    private players: ReadonlyMap<string, PlayerSim>,
  ) {}

  /** 敵の体当たり・突進がプレイヤーに当たった。当たったあとの HP を返す */
  enemyHit(enemy: EnemySim, playerId: string): number {
    const sim = this.players.get(playerId);
    if (!sim) return 0;
    const damage = calcDamage(enemy.stats.attack * enemy.def.power, enemy.stats.element, sim.stats);
    sim.hp = Math.max(0, sim.hp - damage);
    markCombat(sim);
    this.hits.push({ attackerId: enemy.id, targetId: playerId, damage, hp: sim.hp });
    return sim.hp;
  }

  /** 敵が仲間の敵を回復した（回復の数字を出すため、当たった攻撃と同じ知らせに入れる） */
  enemyHealed(enemy: EnemySim, target: EnemySim, amount: number): void {
    this.hits.push({ attackerId: enemy.id, targetId: target.id, damage: amount, hp: target.hp, heal: true });
  }

  /** 斬り払いの2回目以降を、時間が来たら斬る（tick ごとに呼ぶ） */
  tickSlash(id: string, sim: PlayerSim, dt: number): void {
    if (sim.slashHitsLeft <= 0) return;
    sim.slashTimer -= dt;
    if (sim.slashTimer > 0) return;
    sim.slashHitsLeft--;
    sim.slashTimer += SLASH_HIT_INTERVAL;
    this.skillHit(id, sim, 1);
  }

  /** スキル（MP・待ち時間の判定と、踏み込みの移動は client と同じ式。当たりとダメージは server が決める） */
  skill(id: string, sim: PlayerSim, skill: SkillId): void {
    if (!tryStartSkill(sim.move, skill, this.enemies.alive(), this.walkable)) return;
    sim.skillCount++;
    sim.lastSkill = skill;
    this.skillHit(id, sim, skill);
    if (skill === 1) {
      sim.slashHitsLeft = SLASH_HITS - 1;
      sim.slashTimer = SLASH_HIT_INTERVAL;
    }
  }

  /** 通常攻撃（client と同じ式で向きを補正し、扇形に入った敵すべてにダメージを与える） */
  attack(id: string, sim: PlayerSim): void {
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

  /** スキルの1回ぶんの斬り。扇形に入った敵すべてにダメージを与える */
  private skillHit(id: string, sim: PlayerSim, skill: SkillId): void {
    const def = SKILL_DEFS[skill];
    const { x, z, facing } = sim.move;
    for (const enemy of [...this.enemies.alive()]) {
      if (isInAttackFan(x, z, facing, enemy, def.range, def.arcDeg)) this.hitEnemy(id, sim, enemy, def.power);
    }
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
}
