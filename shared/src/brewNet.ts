// 調合のやりとり（E8）。品質を決めるのは server

import type { BrewFinishOutcome, BrewStartOutcome } from "./brew.js";
import type { PotionId } from "./potion.js";

/** 調合を始める（調合室の調合師の近くでだけ受け付ける）。素材は終わるまで減らない */
export interface BrewStartMessage {
  type: "brewStart";
  recipe: PotionId;
  count: number;
}

/** 色合わせの成績を送って、作り終える（材料ごとの点数。server が品質を決める） */
export interface BrewFinishMessage {
  type: "brewFinish";
  scores: number[];
}

/** 調合を始められたか（始めた人にだけ届く。ok なら色合わせのミニゲームを始める） */
export type BrewStartedMessage = { type: "brewStarted" } & BrewStartOutcome;

/** 調合の結果（作った人にだけ届く） */
export type BrewResultMessage = { type: "brewResult" } & BrewFinishOutcome;
