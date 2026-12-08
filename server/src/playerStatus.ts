// プレイヤーの状態異常（毒）と、持ち物から使う消耗品（回復薬・解毒薬）（C7）。server だけで使う

import { POISON_MIN_HP, parseDishItem, POISON_SEC, POISON_TICK_SEC, POTION_HEAL_HP, isUsableItem, poisonDamage } from "@mmorpg/shared";
import type { PlayerSim } from "./playerSim.js";

/** 毒にする（毒の中でまた受けたら、残り時間を元に戻す）。倒れている人は毒にしない */
export function poisonPlayer(sim: PlayerSim): void {
  if (sim.hp <= 0) return;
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
 * 持ち物を1つ使う。回復薬は HP を回復し、解毒薬は毒を治す。料理は食べて、強さが上がる（効き目は1つだけ。新しく食べると入れ替わる）。
 * 倒れている・使っても意味がない（HP が満タン・毒ではない）・持っていないときは使わず false
 */
export function useItemOn(sim: PlayerSim, item: unknown): boolean {
  if (sim.hp <= 0 || !isUsableItem(item)) return false;
  if (item === "potion" && sim.hp >= sim.stats.maxHp) return false;
  if (item === "antidote" && sim.poisonLeft <= 0) return false;
  if (parseDishItem(item)) return sim.progress.eat(item);
  if (!sim.progress.removeItem(item, 1)) return false;
  if (item === "potion") sim.hp = Math.min(sim.stats.maxHp, sim.hp + POTION_HEAL_HP);
  else curePoison(sim);
  return true;
}
