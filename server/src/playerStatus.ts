// プレイヤーの状態異常（毒）と、持ち物から使う消耗品（回復薬・解毒薬）（C7）。server だけで使う

import { POISON_MIN_HP, POISON_SEC, POISON_TICK_SEC, isUsableItem, jobMaxMp, parseDishItem, parsePotionItem, poisonDamage, potionEffect } from "@mmorpg/shared";
import type { PlayerSim } from "./playerSim.js";

/** 毒にする（毒の中でまた受けたら、残り時間を元に戻す）。倒れている人は毒にしない */
export function poisonPlayer(sim: PlayerSim): void {
  if (sim.hp <= 0 || sim.tree.cleric.immuneLeft > 0) return;
  if (sim.poisonLeft <= 0) sim.poisonTimer = POISON_TICK_SEC;
  sim.poisonLeft = POISON_SEC;
}

/** 毒を治す */
export function curePoison(sim: PlayerSim): void {
  sim.poisonLeft = 0;
  sim.poisonTimer = 0;
}

/**
 * 毒の時間を進める（生きている人だけに呼ぶ）。HP が減る間隔が来たら減らし、減った量を返す（減らなければ 0）。
 * 毒だけでは倒れない（POISON_MIN_HP より下がらない）
 */
export function tickPoison(sim: PlayerSim, dt: number): number {
  if (sim.poisonLeft <= 0) return 0;
  sim.poisonLeft = Math.max(0, sim.poisonLeft - dt);
  sim.poisonTimer -= dt;
  if (sim.poisonTimer > 1e-9) return 0;
  sim.poisonTimer += POISON_TICK_SEC;
  if (sim.poisonLeft <= 0) sim.poisonTimer = 0;
  const before = sim.hp;
  sim.hp = Math.max(Math.min(POISON_MIN_HP, sim.hp), sim.hp - poisonDamage(sim.stats.maxHp));
  return before - sim.hp;
}

/**
 * 持ち物を1つ使う。薬は品質に応じた効き目（回復薬・上級回復薬は HP、MP 回復薬は MP、解毒薬は毒を治して少し HP）。
 * 料理は食べて、強さが上がる（効き目は1つだけ。新しく食べると入れ替わる）。
 * 倒れている・使っても意味がない（HP/MP が満タン・毒ではない）・持っていないときは使わず false
 */
export function useItemOn(sim: PlayerSim, item: unknown): boolean {
  if (sim.hp <= 0 || !isUsableItem(item)) return false;
  if (parseDishItem(item)) return sim.progress.eat(item);
  const p = parsePotionItem(item);
  if (!p) return false;
  const e = potionEffect(p.potion, p.quality);
  const maxMp = jobMaxMp(sim.progress.job);
  if (p.potion === "antidote" ? sim.poisonLeft <= 0 : e.hp > 0 ? sim.hp >= sim.stats.maxHp : sim.move.mp >= maxMp) return false;
  if (!sim.progress.removeItem(item, 1)) return false;
  if (e.cure) curePoison(sim);
  if (e.hp > 0) sim.hp = Math.min(sim.stats.maxHp, sim.hp + e.hp);
  if (e.mpRatio > 0) sim.move.mp = Math.min(maxMp, sim.move.mp + Math.round(maxMp * e.mpRatio));
  return true;
}
