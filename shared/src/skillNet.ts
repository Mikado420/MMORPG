// スキルツリーのメッセージ（net.ts の ClientMessage・ServerMessage に含まれる）。
// 今の育て方は、装備のメッセージ（EquipmentView.skills）で届く

import type { SkillSlotFailReason, SkillUpFailReason } from "./skillTree.js";

// ---- client → server ----

/** 今の職業のスキルを1つ上げる（どこでも受け付ける） */
export interface SkillUpMessage {
  type: "skillUp";
  id: string;
}

/** slot 番目（0 から）の枠に、覚えたアクティブをセットする（id が null なら外す） */
export interface SkillSlotMessage {
  type: "skillSlot";
  slot: number;
  id: string | null;
}

/** 今の職業のスキルを全部振り直す（転職所の神官の近くでだけ。お金がかかる） */
export interface SkillResetMessage {
  type: "skillReset";
}

// ---- server → client ----

/** 振り直しできなかった理由（far：神官から遠い・gold：お金が足りない・empty：振ったポイントがない・dead：倒れている） */
export type SkillResetFailReason = "far" | "gold" | "empty" | "dead";

export type SkillAction = "up" | "slot" | "reset";

/** スキルの操作の結果（頼んだ人にだけ届く。変わった育て方は装備のメッセージで届く） */
export type SkillOutcome =
  | { ok: true; action: SkillAction; id?: string; cost?: number }
  | { ok: false; action: SkillAction; reason: SkillUpFailReason | SkillSlotFailReason | SkillResetFailReason };

export type SkillResultMessage = { type: "skillResult" } & SkillOutcome;
