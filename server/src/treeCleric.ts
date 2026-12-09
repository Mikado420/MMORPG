import {
  BLESSING_HEAL_ATTACK_RATIO,
  BLESSING_HEAL_MAX_HP_RATIO,
  BLESSING_SEC,
  BLESSING_TICK_SEC,
  CHAIN_MAX_STACKS,
  CHAIN_WINDOW_SEC,
  CLERIC_SUPPORT_RANGE,
  DISCORD_DOWN,
  DISCORD_DOWN_MAX,
  DISCORD_DOWN_PER_LEVEL,
  DISCORD_POWER,
  DISCORD_RADIUS,
  DISCORD_SEC,
  GRACE_SEC,
  MARCH_ATTACK_MULT,
  PURIFY_IMMUNE_SEC,
  PURIFY_IMMUNE_SEC_PER_LEVEL,
  inBlast,
  inSupportRange,
  skillPowerScale,
  type ExtSkillId,
  statPowerMult,
} from "@mmorpg/shared";
import { curePoison } from "./playerStatus.js";
import type { PlayerSim } from "./playerSim.js";
import type { SupportMods } from "./clericSupport.js";
import type { TreeSkillHost } from "./treeSkills.js";

/** 聖職者のスキル（祝福の歌・浄化の旋律・不協和音）と、パッシブの戦いの効果（回復・強化・判定は server）。状態は、効果を受ける人の sim.tree.cleric */
export class ClericSkills {
  constructor(private host: TreeSkillHost) {}

  /** 演奏の届く範囲（響きの心得で広がる） */
  range(sim: PlayerSim): number {
    return CLERIC_SUPPORT_RANGE * (1 + sim.progress.passive("resonance"));
  }

  /**
   * 演奏を始める（癒しの調べ・戦いの行進曲・新しい演奏のすべて）。旋律の連鎖：続けて演奏した回数を数え、
   * そのぶん効果時間が延びる。返すのは、この演奏で使う効果時間の倍率
   */
  beginPlay(sim: PlayerSim): number {
    const c = sim.tree.cleric;
    c.chainStacks = c.chainLeft > 0 ? Math.min(CHAIN_MAX_STACKS, c.chainStacks + 1) : 0;
    c.chainLeft = CHAIN_WINDOW_SEC;
    return 1 + sim.progress.passive("chain") * c.chainStacks;
  }

  /** 癒しの調べ・戦いの行進曲が使う、演奏の補正（心得・慈愛・範囲・連鎖・加護） */
  mods(sim: PlayerSim, durMult: number): SupportMods {
    const p = sim.progress;
    return {
      range: this.range(sim),
      healMult: (1 + p.passive("instrument")) * (1 + p.passive("mercy")),
      marchBoost: 1 + p.passive("instrument"),
      durMult,
    };
  }

  /** 新しい演奏を使って true を返す（待ち時間は呼ぶ側が入れた） */
  cast(id: string, sim: PlayerSim, ext: ExtSkillId, level: number): boolean {
    switch (ext) {
      case "blessing_song":
        this.blessing(id, sim, level, this.beginPlay(sim));
        return true;
      case "purify":
        this.purify(sim, level, this.beginPlay(sim));
        return true;
      case "discord":
        this.discord(id, sim, level, this.beginPlay(sim));
        return true;
      default:
        return false;
    }
  }

  /** 演奏の届く範囲の、生きている人全員（自分を含む） */
  private allies(sim: PlayerSim): Array<[string, PlayerSim]> {
    const { x, z } = sim.move;
    const range = this.range(sim);
    return [...this.host.players].filter(([, p]) => p.hp > 0 && inSupportRange(x, z, p.move.x, p.move.z, range));
  }

  /** 祝福の歌：範囲の全員に、少しずつ回復し続ける効果を付ける（回復量は、かけた人の攻撃力と最大HPで決まる） */
  private blessing(id: string, sim: PlayerSim, level: number, durMult: number): void {
    const p = sim.progress;
    // 知力：回復の効果も強くなる
    const healMult = (1 + p.passive("instrument")) * (1 + p.passive("mercy")) * skillPowerScale(level) * statPowerMult(p.job, p.statsNow());
    for (const [, ally] of this.allies(sim)) {
      const c = ally.tree.cleric;
      c.regenLeft = BLESSING_SEC * durMult;
      c.regenTimer = BLESSING_TICK_SEC;
      c.regenOwner = id;
      c.regenAmount = Math.max(1, Math.round((ally.stats.maxHp * BLESSING_HEAL_MAX_HP_RATIO + sim.stats.attack * BLESSING_HEAL_ATTACK_RATIO) * healMult));
    }
  }

  /** 浄化の旋律：範囲の全員の毒を治し、しばらく毒にかからなくする */
  private purify(sim: PlayerSim, level: number, durMult: number): void {
    const sec = (PURIFY_IMMUNE_SEC + PURIFY_IMMUNE_SEC_PER_LEVEL * (level - 1)) * durMult;
    for (const [, ally] of this.allies(sim)) {
      curePoison(ally);
      ally.tree.cleric.immuneLeft = sec;
    }
  }

  /** 不協和音：周りの敵の攻撃力と防御力を下げ、小ダメージを与える */
  private discord(id: string, sim: PlayerSim, level: number, durMult: number): void {
    const boost = 1 + sim.progress.passive("instrument");
    const down = Math.min(DISCORD_DOWN_MAX, (DISCORD_DOWN + DISCORD_DOWN_PER_LEVEL * (level - 1)) * boost);
    for (const enemy of inBlast(sim.move.x, sim.move.z, DISCORD_RADIUS, [...this.host.enemies.alive()])) {
      if (enemy.hp <= 0) continue;
      this.host.hit(id, sim, enemy, DISCORD_POWER * skillPowerScale(level) * boost, "none", true);
      if (enemy.hp <= 0) continue;
      enemy.discordLeft = DISCORD_SEC * durMult;
      enemy.discordDown = down;
    }
  }

  /** 時間を進める（tick ごと）。祝福の歌の回復・加護・毒の免疫・連鎖の時間 */
  tick(id: string, sim: PlayerSim, dt: number): void {
    const c = sim.tree.cleric;
    c.graceLeft = Math.max(0, c.graceLeft - dt);
    c.immuneLeft = Math.max(0, c.immuneLeft - dt);
    c.chainLeft = Math.max(0, c.chainLeft - dt);
    if (c.regenLeft <= 0) return;
    c.regenLeft = Math.max(0, c.regenLeft - dt);
    c.regenTimer -= dt;
    if (c.regenTimer > 0) return;
    c.regenTimer += BLESSING_TICK_SEC;
    this.host.heal(c.regenOwner, id, sim, c.regenAmount);
    const owner = this.host.players.get(c.regenOwner);
    if (owner) this.giveGrace(owner, sim);
  }

  /** 回復した相手に、聖なる加護（防御力が短時間上がる）を付ける */
  giveGrace(caster: PlayerSim, target: PlayerSim): void {
    const v = caster.progress.passive("grace");
    if (v <= 0) return;
    target.tree.cleric.graceLeft = GRACE_SEC;
    target.tree.cleric.graceDefense = v;
  }

  /** 防御力にかかる倍率（聖なる加護） */
  defenseMult(sim: PlayerSim): number {
    const c = sim.tree.cleric;
    return c.graceLeft > 0 ? 1 + c.graceDefense : 1;
  }

  /** 攻撃力にかかる倍率（戦いの行進曲。強化量は楽器の心得で変わる） */
  marchMult(sim: PlayerSim): number {
    return sim.marchLeft > 0 ? 1 + (MARCH_ATTACK_MULT - 1) * sim.tree.cleric.marchBoost : 1;
  }
}
