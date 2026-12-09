import { MARCH_SEC, healAmount, inSupportRange, statPowerMult, type HitEvent } from "@mmorpg/shared";
import type { PlayerSim } from "./playerSim.js";

/** 演奏の補正（聖職者のスキルツリーのパッシブで変わる。何もなければ基本のまま） */
export interface SupportMods {
  /** 効果が届く距離（m） */
  range: number;
  /** 癒しの調べの回復量にかける倍率 */
  healMult: number;
  /** 戦いの行進曲の強化量の倍率 */
  marchBoost: number;
  /** 効果時間にかける倍率（旋律の連鎖） */
  durMult: number;
}

/**
 * 聖職者の演奏の効果（server が決める）。自分と、周り mods.range 以内の生きているプレイヤー全員に効く。
 * 1：癒しの調べ（HP を回復し、回復の数字を出すため hits に足す）、2：戦いの行進曲（攻撃力が上がる時間を付ける）。
 * 倒れている人には効かない。onHealed は、回復した相手ごとに呼ぶ（聖なる加護）
 */
export function playSupport(
  casterId: string,
  caster: PlayerSim,
  skill: 1 | 2,
  players: ReadonlyMap<string, PlayerSim>,
  hits: HitEvent[],
  mods: SupportMods,
  onHealed: (target: PlayerSim) => void = () => {},
): void {
  const { x, z } = caster.move;
  for (const [id, p] of players) {
    if (p.hp <= 0 || !inSupportRange(x, z, p.move.x, p.move.z, mods.range)) continue;
    if (skill === 2) {
      p.marchLeft = MARCH_SEC * mods.durMult;
      p.tree.cleric.marchBoost = mods.marchBoost;
      continue;
    }
    const before = p.hp;
    p.hp = Math.min(p.stats.maxHp, p.hp + Math.round(healAmount(p.stats.maxHp, caster.stats.attack) * mods.healMult * statPowerMult(caster.progress.job, caster.progress.statsNow())));
    if (p.hp > before) hits.push({ attackerId: casterId, targetId: id, damage: p.hp - before, hp: p.hp, heal: true });
    onHealed(p);
  }
}
