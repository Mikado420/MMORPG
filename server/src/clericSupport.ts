import { MARCH_SEC, healAmount, inSupportRange, type HitEvent } from "@mmorpg/shared";
import type { PlayerSim } from "./playerSim.js";

/**
 * 聖職者の演奏の効果（server が決める）。自分と、周り CLERIC_SUPPORT_RANGE 以内の生きているプレイヤー全員に効く。
 * 1：癒しの調べ（HP を回復し、回復の数字を出すため hits に足す）、2：戦いの行進曲（攻撃力が上がる時間を付ける）。
 * 倒れている人には効かない
 */
export function playSupport(
  casterId: string,
  caster: PlayerSim,
  skill: 1 | 2,
  players: ReadonlyMap<string, PlayerSim>,
  hits: HitEvent[],
): void {
  const { x, z } = caster.move;
  for (const [id, p] of players) {
    if (p.hp <= 0 || !inSupportRange(x, z, p.move.x, p.move.z)) continue;
    if (skill === 2) {
      p.marchLeft = MARCH_SEC;
      continue;
    }
    const before = p.hp;
    p.hp = Math.min(p.stats.maxHp, p.hp + healAmount(p.stats.maxHp, caster.stats.attack));
    if (p.hp > before) hits.push({ attackerId: casterId, targetId: id, damage: p.hp - before, hp: p.hp, heal: true });
  }
}
