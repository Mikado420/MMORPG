import {
  CHARGE_ARC_DEG,
  CHARGE_MAX_STAGE,
  CHARGE_POWERS,
  CHARGE_RANGE,
  CRIT_BASE_MULT,
  CRIT_CHANCE_PER_LEVEL,
  CRIT_MULT_PER_LEVEL,
  EXT_SKILL_DEFS,
  FLAME_BONUS_POWER,
  FLAME_SEC,
  FORESIGHT_SEC,
  MANA_SLASH_ARC_DEG,
  MANA_SLASH_POWER,
  MANA_SLASH_RANGE,
  PARRY_COUNTER_PER_LEVEL,
  PARRY_COUNTER_POWER,
  PARRY_SEC,
  PROVOKE_DAMAGE_TAKEN_MULT,
  PROVOKE_DAMAGE_TAKEN_PER_LEVEL,
  PROVOKE_POWER,
  PROVOKE_RADIUS,
  PROVOKE_SEC,
  SKULL_ARC_DEG,
  SKULL_DEFENSE_IGNORE,
  SKULL_POWER,
  SKULL_RANGE,
  SURGE_ATTACK_COOLDOWN_MULT,
  SURGE_ATTACK_MULT,
  SURGE_ATTACK_PER_LEVEL,
  SURGE_HP_COST_RATIO,
  SURGE_SEC,
  WHIRL_HITS,
  WHIRL_HIT_INTERVAL,
  WHIRL_POWER,
  WHIRL_RANGE,
  inBlast,
  isInAttackFan,
  sanitizeCharge,
  skillPowerScale,
  type Element,
  type ExtSkillId,
  statAttackCooldownMult,
} from "@mmorpg/shared";
import type { Enemies, EnemySim } from "./enemies.js";
import { taunt } from "./enemyAi.js";
import { ClericSkills } from "./treeCleric.js";
import { MageSkills } from "./treeMage.js";
import { RogueSkills } from "./treeRogue.js";
import { markCombat } from "./playerVitals.js";
import type { PlayerSim } from "./playerSim.js";

/** 敵に当てるときの、追加の指定 */
export interface HitOptions {
  /** 敵の防御力を、この割合だけ無視する（0〜1） */
  ignoreDefense?: number;
  /** 毒のダメージ（会心・倍率・隠密・毒付けの対象にならない） */
  dot?: boolean;
  /** 弱点に当たったとき、会心が確定する */
  critOnWeak?: boolean;
  /** 魔法のダメージ（水晶スライムが跳ね返す） */
  magic?: boolean;
  /** 剣士の魔法剣の技（筋力と知力の大きい方で強くなる） */
  magicSword?: boolean;
  /** スキルで当てた（HitEvent の skill 印を付ける） */
  skill?: boolean;
  /** 通常攻撃に付く追加ダメージ（スキルの手応え：大きい数字・光は出さない） */
  basic?: boolean;
}

/** PlayerCombat が持っている「敵に当てる」しくみ（スキルから使う） */
export interface TreeSkillHost {
  enemies: Enemies;
  hit(id: string, sim: PlayerSim, enemy: EnemySim, power: number, element?: Element, area?: boolean, opts?: HitOptions): void;
  /** 当たった攻撃の知らせに、ダメージ0の防御を入れる */
  guarded(enemy: EnemySim, playerId: string, sim: PlayerSim): void;
  rng: () => number;
  /** 部屋にいるプレイヤー（回復・強化の相手を探すのに使う） */
  players: ReadonlyMap<string, PlayerSim>;
  /** 回復する（HP を増やし、回復の数字を出す。倒れている人は回復しない） */
  heal(casterId: string, targetId: string, target: PlayerSim, amount: number): void;
}

/**
 * スキルツリーのアクティブスキルとパッシブの戦いの効果（判定とダメージは server）。
 * 待ち時間・効き目の残り時間は sim.tree に持つ
 */
export class TreeSkills {
  /** 盗賊・狩人のスキル */
  readonly rogue: RogueSkills;
  /** 魔道士のスキル（水槍・精霊） */
  readonly mage: MageSkills;
  /** 聖職者のスキル（祝福の歌・浄化の旋律・不協和音） */
  readonly cleric: ClericSkills;

  constructor(private host: TreeSkillHost) {
    this.rogue = new RogueSkills(host);
    this.mage = new MageSkills(host);
    this.cleric = new ClericSkills(host);
  }

  /** その人のスキルの待ち時間の残り（秒） */
  cooldownLeft(sim: PlayerSim, id: ExtSkillId): number {
    return sim.tree.cd[id] ?? 0;
  }

  /** スキルを使う（MP・待ち時間は呼ぶ側が確かめて、MP を使ったあと）。level はスキルレベル、charge は溜めた段階 */
  cast(id: string, sim: PlayerSim, ext: ExtSkillId, level: number, charge: number, from = { x: sim.move.x, z: sim.move.z }): void {
    const t = sim.tree;
    const scale = skillPowerScale(level);
    t.cd[ext] = EXT_SKILL_DEFS[ext].cooldown;
    if (this.rogue.cast(id, sim, ext, level, charge, from)) return;
    if (this.mage.cast(id, sim, ext, level) || this.cleric.cast(id, sim, ext, level)) return;
    switch (ext) {
      case "provoke":
        this.provoke(id, sim, level, scale);
        break;
      case "parry":
        t.parryLeft = PARRY_SEC;
        t.parryLevel = level;
        break;
      case "flame_blade":
        t.flameLeft = FLAME_SEC;
        t.flameScale = scale;
        break;
      case "mana_slash":
        this.fan(id, sim, MANA_SLASH_POWER * scale, MANA_SLASH_RANGE, MANA_SLASH_ARC_DEG, "none", { magicSword: true });
        break;
      case "blood_surge": {
        // HP を削る（1 より下がらない）。昂ぶりは重ねがけしても時間が戻るだけ
        const cost = Math.max(0, Math.min(Math.round(sim.stats.maxHp * SURGE_HP_COST_RATIO), sim.hp - 1));
        sim.hp -= cost;
        markCombat(sim);
        t.surgeLeft = SURGE_SEC;
        t.surgeLevel = level;
        break;
      }
      case "whirlwind":
        this.fan(id, sim, WHIRL_POWER * scale, WHIRL_RANGE, 360, "none");
        t.whirlHitsLeft = WHIRL_HITS - 1;
        t.whirlTimer = WHIRL_HIT_INTERVAL;
        t.whirlScale = scale;
        break;
      case "charge_slash": {
        const stage = sanitizeCharge(charge, CHARGE_MAX_STAGE);
        let power = CHARGE_POWERS[stage]! * scale;
        // 会心の極み：溜め斬りが会心することがある
        const critLv = Math.round(sim.progress.passive("crit") / CRIT_CHANCE_PER_LEVEL);
        if (critLv > 0 && this.host.rng() < sim.progress.passive("crit")) power *= CRIT_BASE_MULT + CRIT_MULT_PER_LEVEL * critLv;
        this.fan(id, sim, power, CHARGE_RANGE, CHARGE_ARC_DEG, "none");
        break;
      }
      case "skullsplit":
        this.skullsplit(id, sim, SKULL_POWER * scale);
        break;
    }
  }

  /** 挑発の構え：周りの敵の狙いを自分に向け、小ダメージを与え、しばらく受けるダメージを減らす */
  private provoke(id: string, sim: PlayerSim, level: number, scale: number): void {
    sim.tree.tauntLeft = PROVOKE_SEC;
    sim.tree.tauntMult = Math.max(0.2, PROVOKE_DAMAGE_TAKEN_MULT - PROVOKE_DAMAGE_TAKEN_PER_LEVEL * (level - 1));
    for (const enemy of inBlast(sim.move.x, sim.move.z, PROVOKE_RADIUS, [...this.host.enemies.alive()])) {
      if (enemy.hp <= 0) continue;
      this.host.hit(id, sim, enemy, PROVOKE_POWER * scale, "none", true);
      if (enemy.hp > 0) taunt(enemy, id);
    }
  }

  /** 扇形の中の敵すべてに当てる */
  private fan(id: string, sim: PlayerSim, power: number, range: number, arcDeg: number, element: Element, opts?: HitOptions): void {
    const { x, z, facing } = sim.move;
    for (const enemy of [...this.host.enemies.alive()]) {
      if (isInAttackFan(x, z, facing, enemy, range, arcDeg)) this.host.hit(id, sim, enemy, power, element, false, opts);
    }
  }

  /** 兜割り：扇形の中で一番近い1体に、防御を一部無視して当てる */
  private skullsplit(id: string, sim: PlayerSim, power: number): void {
    const { x, z, facing } = sim.move;
    let best: EnemySim | null = null;
    let bestDist = Infinity;
    for (const enemy of this.host.enemies.alive()) {
      if (!isInAttackFan(x, z, facing, enemy, SKULL_RANGE, SKULL_ARC_DEG)) continue;
      const d = Math.hypot(enemy.x - x, enemy.z - z);
      if (d < bestDist) {
        best = enemy;
        bestDist = d;
      }
    }
    if (best) this.host.hit(id, sim, best, power, "none", false, { ignoreDefense: SKULL_DEFENSE_IGNORE });
  }

  /** 時間を進める（tick ごと）。旋風斬りの続きを斬る */
  tick(id: string, sim: PlayerSim, dt: number): void {
    const t = sim.tree;
    this.rogue.tick(id, sim, dt);
    this.mage.tick(id, sim, dt);
    this.cleric.tick(id, sim, dt);
    for (const k of Object.keys(t.cd)) if (t.cd[k]! > 0) t.cd[k] = Math.max(0, t.cd[k]! - dt);
    t.tauntLeft = Math.max(0, t.tauntLeft - dt);
    t.parryLeft = Math.max(0, t.parryLeft - dt);
    t.flameLeft = Math.max(0, t.flameLeft - dt);
    t.surgeLeft = Math.max(0, t.surgeLeft - dt);
    // 見切り：回避している間と、終わってから少しのあいだ
    if (sim.move.dodgeTimeLeft > 0) t.foresightLeft = FORESIGHT_SEC + sim.move.dodgeTimeLeft;
    else t.foresightLeft = Math.max(0, t.foresightLeft - dt);
    if (t.whirlHitsLeft > 0) {
      t.whirlTimer -= dt;
      if (t.whirlTimer <= 0) {
        t.whirlHitsLeft--;
        t.whirlTimer += WHIRL_HIT_INTERVAL;
        this.fan(id, sim, WHIRL_POWER * t.whirlScale, WHIRL_RANGE, 360, "none");
      }
    }
  }

  /** 通常攻撃が当たった敵への、炎刃付与の追加ダメージ */
  flameBonus(id: string, sim: PlayerSim, enemy: EnemySim): void {
    if (sim.tree.flameLeft > 0 && enemy.hp > 0) this.host.hit(id, sim, enemy, FLAME_BONUS_POWER * sim.tree.flameScale, "fire", false, { magicSword: true, basic: true });
  }

  /** 通常攻撃を始めたとき：血の昂ぶりの間は待ち時間が短くなる */
  quickenAttack(sim: PlayerSim): void {
    if (sim.tree.surgeLeft > 0) sim.move.attackCooldownLeft *= SURGE_ATTACK_COOLDOWN_MULT;
    sim.move.attackCooldownLeft *= this.rogue.attackCooldownMult(sim) * this.mage.attackCooldownMult(sim);
    // 敏捷：通常攻撃が速くなる
    sim.move.attackCooldownLeft *= statAttackCooldownMult(sim.progress.statsNow());
  }

  /** 攻撃力にかかる倍率（血の昂ぶり・狂戦の体・見切り・戦いの行進曲など） */
  attackMult(sim: PlayerSim): number {
    const t = sim.tree;
    let m = 1;
    if (t.surgeLeft > 0) m *= SURGE_ATTACK_MULT + SURGE_ATTACK_PER_LEVEL * (t.surgeLevel - 1);
    // 狂戦の体：HP が減るほど上がる
    const lost = 1 - sim.hp / Math.max(1, sim.stats.maxHp);
    m *= 1 + sim.progress.passive("berserk") * Math.max(0, lost);
    if (t.foresightLeft > 0) m *= 1 + sim.progress.passive("foresight");
    return m * this.rogue.attackMult(sim) * this.cleric.marchMult(sim);
  }

  /** 受けるダメージにかかる倍率（挑発の構え・精霊同調） */
  damageTakenMult(sim: PlayerSim): number {
    return (sim.tree.tauntLeft > 0 ? sim.tree.tauntMult : 1) * this.mage.damageTakenMult(sim);
  }

  /** 敵の攻撃を受け流せるなら、受け流して反撃する（そのとき true。ダメージは受けない） */
  tryParry(id: string, sim: PlayerSim, enemy: EnemySim): boolean {
    const t = sim.tree;
    if (t.parryLeft <= 0) return false;
    t.parryLeft = 0;
    this.host.guarded(enemy, id, sim);
    this.host.hit(id, sim, enemy, PARRY_COUNTER_POWER + PARRY_COUNTER_PER_LEVEL * (t.parryLevel - 1) * PARRY_COUNTER_POWER, "none");
    return true;
  }
}
