import { STELES, STELE_IDS, STELE_TOUCH_RANGE, isSteleId, steleAt, type SteleId, type WarpFailReason } from "@mmorpg/shared";
import type { PlayerSim } from "./playerSim.js";

/** 石碑での移動の結果 */
export type WarpOutcome = { ok: true; to: SteleId } | { ok: false; reason: WarpFailReason };

/** 近くの石碑に触れたことにする。はじめて触れた石碑を返す（なければ null） */
export function touchSteles(sim: PlayerSim): SteleId | null {
  const { x, z } = sim.move;
  for (const id of STELE_IDS) {
    const s = STELES[id];
    if (Math.hypot(s.x - x, s.z - z) <= STELE_TOUCH_RANGE && sim.progress.learnStele(id)) return id;
  }
  return null;
}

/**
 * 石碑のそばから、触れたことのある別の石碑の前へ移す。
 * 倒れている・石碑から遠い・知らない行き先・今いる石碑と同じ、なら移さない
 */
export function warp(sim: PlayerSim, to: unknown): WarpOutcome {
  if (sim.hp <= 0) return { ok: false, reason: "dead" };
  if (!isSteleId(to) || !sim.progress.knowsStele(to)) return { ok: false, reason: "unknown" };
  const here = steleAt(sim.move.x, sim.move.z);
  if (!here) return { ok: false, reason: "far" };
  if (here.id === to) return { ok: false, reason: "same" };
  const dest = STELES[to];
  sim.move.x = dest.arriveX;
  sim.move.z = dest.arriveZ;
  sim.move.facing = Math.atan2(dest.x - dest.arriveX, dest.z - dest.arriveZ) + Math.PI;
  sim.move.dodgeTimeLeft = 0;
  return { ok: true, to };
}
