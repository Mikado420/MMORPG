import type { BuffSave, CookFinishOutcome, CookStartOutcome } from "./cook.js";
import type { DishId } from "./dish.js";
import type { PotionId } from "./potion.js";
import type { CraftFinishOutcome, CraftStartOutcome, RecipeId } from "./craft.js";
import type { JobChangeOutcome } from "./jobs.js";
import type { EquipSave, EquipSlot, JobId, LevelSave } from "./save.js";
import type { DungeonId } from "./dungeons.js";
import type { SteleId, WarpFailReason } from "./steles.js";
import type { JobSkillSave } from "./skillTree.js";
import type { StatSave } from "./stats.js";

// 装備・鍛冶・転職・転移の石碑のメッセージ（net.ts の ClientMessage・ServerMessage に含まれる）

// ---- client → server ----

/** 袋の index 番目の装備を着ける */
export interface EquipMessage {
  type: "equip";
  index: number;
}

/** 着けている装備を外す */
export interface UnequipMessage {
  type: "unequip";
  slot: EquipSlot;
}

/** 着けている装備を強化する（鍛冶屋の親方の近くでだけ受け付ける） */
export interface EnhanceMessage {
  type: "enhance";
  slot: EquipSlot;
}

/** 鍛冶を始める（鍛冶屋の親方の近くでだけ受け付ける）。素材は終わるまで減らない */
export interface CraftStartMessage {
  type: "craftStart";
  recipe: RecipeId;
  /** まとめて作る数 */
  count: number;
}

/** ミニゲームの成績を送って、作り終える（リング1回ごとの点数。server が品質を決める） */
export interface CraftFinishMessage {
  type: "craftFinish";
  scores: number[];
}

/** 料理を始める（調理場の料理人の近くでだけ受け付ける）。素材は終わるまで減らない */
export interface CookStartMessage {
  type: "cookStart";
  recipe: DishId;
  count: number;
}

/** 火加減のミニゲームの成績を送って、作り終える（合図ごとの点数。server が品質を決める） */
export interface CookFinishMessage {
  type: "cookFinish";
  scores: number[];
}

/** 転職所の神官の近くで、職業を変える（変えてよいか・装備の入れ替えは server が決める） */
export interface ChangeJobMessage {
  type: "changeJob";
  job: JobId;
}

/** 転移の石碑で、触れたことのある別の石碑へ移動する（石碑の近くでだけ受け付ける） */
export interface WarpMessage {
  type: "warp";
  to: SteleId;
}

// ---- server → client ----

/** 自分の装備（着けているものと、袋の中身）。自分にだけ届く。入室したときと、変わったときに届く */
export interface EquipmentView {
  equipment: Record<EquipSlot, EquipSave | null>;
  gear: EquipSave[];
  /** 強化に続けて失敗した回数 */
  enhanceFails: number;
  /** 今の職業と、職業ごとのレベル・経験値（今の職業のぶんは、戦うと増えるので状態のメッセージの値を使う） */
  job: JobId;
  jobs: Record<JobId, LevelSave>;
  /** 鍛冶（生産）のレベルと経験値 */
  smithing: LevelSave;
  /** 料理（生産）のレベルと経験値 */
  cooking: LevelSave;
  /** 調合（生産）のレベルと経験値 */
  brewing: LevelSave;
  /** 効いている料理と残り時間（なければ null。残り時間は届いたときの値で、client が数える） */
  buff: BuffSave | null;
  /** 使えるレシピ */
  recipes: RecipeId[];
  /** 使える料理のレシピ */
  dishes: DishId[];
  /** 使える調合のレシピ */
  potions: PotionId[];
  /** 今の職業のスキルの育て方（残りのポイントは、レベルから client が計算する） */
  skills: JobSkillSave;
  /** 今の職業のステータスの振り方（残りのポイントは、レベルから client が計算する） */
  stats: StatSave;
}

export interface EquipmentMessage extends EquipmentView {
  type: "equipment";
}

/** 強化できなかった理由 */
export type EnhanceFailReason = "no_equip" | "max" | "no_material" | "far";

/** 強化の結果（強化を頼んだ人にだけ届く） */
export type EnhanceOutcome =
  | { ok: true; success: boolean; rate: number; plus: number }
  | { ok: false; reason: EnhanceFailReason };

export type EnhanceResultMessage = { type: "enhanceResult"; slot: EquipSlot } & EnhanceOutcome;

/** 鍛冶を始められたか（始めた人にだけ届く。ok ならミニゲームを始める） */
export type CraftStartedMessage = { type: "craftStarted" } & CraftStartOutcome;

/** 鍛冶の結果（作った人にだけ届く） */
export type CraftResultMessage = { type: "craftResult" } & CraftFinishOutcome;

/** 料理を始められたか（始めた人にだけ届く。ok なら火加減のミニゲームを始める） */
export type CookStartedMessage = { type: "cookStarted" } & CookStartOutcome;

/** 料理の結果（作った人にだけ届く） */
export type CookResultMessage = { type: "cookResult" } & CookFinishOutcome;

/** 転職の結果（頼んだ人にだけ届く。転職できたら、装備は装備のメッセージで変わる） */
export type JobResultMessage = { type: "jobResult" } & JobChangeOutcome;

/** 触れたことのある転移の石碑（自分にだけ届く。入室したときと、新しく触れたときに届く） */
export interface StelesMessage {
  type: "steles";
  known: SteleId[];
  /** 中ボスを倒した記録（聖域の結界を通れるかに使う。古い server からは付かない） */
  bosses?: DungeonId[];
  /** 今回新しく触れた石碑（入室したときは付かない） */
  learned?: SteleId;
  /** 見つけた場所の id（大きな地図に使う。古い server からは付かない） */
  found?: string[];
}

/** 石碑での移動の結果（頼んだ人にだけ届く。移動できたら、位置は状態のメッセージで変わる） */
export type WarpResultMessage = { type: "warpResult" } & ({ ok: true; to: SteleId } | { ok: false; reason: WarpFailReason });
