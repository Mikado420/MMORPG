// ステータスのメッセージ（net.ts の ClientMessage・ServerMessage に含まれる）。
// 今の振り方は、装備のメッセージ（EquipmentView.stats）で届く

import type { StatAllocFailReason, StatSave } from "./stats.js";

// ---- client → server ----

/** 今の職業のステータスにポイントを振る（どこでも受け付ける。add はステータスごとに足す数） */
export interface StatAllocMessage {
  type: "statAlloc";
  add: Partial<StatSave>;
}

/** 今の職業のステータスを全部振り直す（転職所の神官の近くでだけ。お金がかかる） */
export interface StatResetMessage {
  type: "statReset";
}

// ---- server → client ----

/** 振り直しできなかった理由（far：神官から遠い・gold：お金が足りない・empty：振ったポイントがない・dead：倒れている） */
export type StatResetFailReason = "far" | "gold" | "empty" | "dead";

export type StatAction = "alloc" | "reset";

/** ステータスの操作の結果（頼んだ人にだけ届く。変わった振り方は装備のメッセージで届く） */
export type StatOutcome =
  | { ok: true; action: StatAction; cost?: number }
  | { ok: false; action: StatAction; reason: StatAllocFailReason | StatResetFailReason };

export type StatResultMessage = { type: "statResult" } & StatOutcome;
