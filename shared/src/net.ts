// client と server のやりとりで使う名前と形（WebSocket で JSON を送る）

import type { EnemyAct, EnemyKind } from "./enemyDefs.js";
import type { CraftFinishOutcome, CraftStartOutcome, RecipeId } from "./craft.js";
import type { CaveEnterFailReason, CaveLeaveFailReason } from "./cave.js";
import type { InventoryEntry, ItemId } from "./items.js";
import type { EquipSave, EquipSlot, LevelSave } from "./save.js";
import type { SteleId, WarpFailReason } from "./steles.js";

/** WebSocket で接続するパス（例：wss://xxx.workers.dev/ws） */
export const WS_PATH = "/ws";

/** 移動の計算1回ぶんの入力 */
export interface PlayerInput {
  /** 入力の通し番号（1から増える） */
  seq: number;
  /** 進みたい方向の x（東）。長さ1以下 */
  mx: number;
  /** 進みたい方向の z（北）。長さ1以下 */
  mz: number;
  /** この回に回避を始めたいか */
  dodge: boolean;
  /** この回に通常攻撃をしたいか（送る量を減らすため、true のときだけ付ける） */
  attack?: boolean;
  /** この回に使いたいスキル（1：斬り払い、2：踏み込み斬り。使うときだけ付ける） */
  skill?: 1 | 2;
}

/** server が配る1人ぶんの状態（client から見える形） */
export interface PlayerStateView {
  x: number;
  z: number;
  facing: number;
  dodgeTimeLeft: number;
  dodgeCooldownLeft: number;
  dodgeDirX: number;
  dodgeDirZ: number;
  attackCooldownLeft: number;
  /** これまでに通常攻撃をした回数（増えたら、ほかの人の画面で攻撃の動きを見せる） */
  attackCount: number;
  /** これまでにスキルを使った回数と、最後に使ったスキル（増えたら、ほかの人の画面でスキルの動きを見せる） */
  skillCount: number;
  lastSkill: 1 | 2;
  mp: number;
  maxMp: number;
  slashCooldownLeft: number;
  thrustCooldownLeft: number;
  hp: number;
  maxHp: number;
  /** 倒れているとき、復活までの残り時間（秒）。生きていれば 0 */
  respawnLeft: number;
  /** レベルと、今のレベルでたまっている経験値 */
  level: number;
  exp: number;
  /** server が最後に処理した入力の seq */
  lastSeq: number;
}

/** 状態のメッセージに入る1人ぶん */
export interface PlayerSnapshot extends PlayerStateView {
  id: string;
}

/** server が配る敵1体ぶんの状態 */
export interface EnemySnapshot {
  id: string;
  kind: EnemyKind;
  level: number;
  x: number;
  z: number;
  facing: number;
  /** 今の動き（見た目に使う） */
  act: EnemyAct;
  hp: number;
  maxHp: number;
  /** 激昂しているか（激昂する敵だけに付く。1 なら激昂中） */
  rage?: 0 | 1;
}

/** 地面に落ちているアイテム1つぶん */
export interface DropSnapshot {
  id: string;
  item: ItemId;
  count: number;
  x: number;
  z: number;
}

/** だれかがアイテムを拾ったことの知らせ */
export interface PickupEvent {
  playerId: string;
  item: ItemId;
  count: number;
}

/** 攻撃が当たったことの知らせ（ダメージの数字を出すのに使う） */
export interface HitEvent {
  /** 攻撃した側の id（プレイヤーまたは敵） */
  attackerId: string;
  /** 当たった相手の id（敵またはプレイヤー） */
  targetId: string;
  damage: number;
  /** 当たったあとの相手の HP */
  hp: number;
  /** ダメージではなく回復（呪術師が仲間を回復した）。damage は回復した量 */
  heal?: true;
}

// ---- client → server ----

/** 入力をいくつかまとめて送る（送る回数を減らすため） */
export interface InputMessage {
  type: "input";
  inputs: PlayerInput[];
}

/**
 * 接続したらまず送る。合言葉があれば付ける（なければ、server が新しく発行する）。
 * これが届くまで、server は部屋に入れない
 */
export interface HelloMessage {
  type: "hello";
  token?: string;
}

/** 名前を変える（使えない名前なら server は何もしない） */
export interface RenameMessage {
  type: "rename";
  name: string;
}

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

/** 転移の石碑で、触れたことのある別の石碑へ移動する（石碑の近くでだけ受け付ける） */
export interface WarpMessage {
  type: "warp";
  to: SteleId;
}

/** 洞窟の入口で、洞窟に入りたいと伝える（入口の近くでだけ受け付ける） */
export interface EnterCaveMessage {
  type: "enterCave";
}

/** 洞窟の出口（族長を倒したあとは、最奥の帰り道の光でも）で、外に出たいと伝える */
export interface LeaveCaveMessage {
  type: "leaveCave";
}

export type ClientMessage =
  | EnterCaveMessage
  | LeaveCaveMessage
  | WarpMessage
  | InputMessage
  | HelloMessage
  | RenameMessage
  | EquipMessage
  | UnequipMessage
  | EnhanceMessage
  | CraftStartMessage
  | CraftFinishMessage;

// ---- server → client ----

/** 入室した直後に1回だけ届く。自分の id と、合言葉（端末に保存する）と名前を知らせる */
export interface WelcomeMessage {
  type: "welcome";
  id: string;
  token: string;
  name: string;
}

/** 部屋にいる人の名前の一覧（入室・退室・名前を変えたときに全員に届く） */
export interface NamesMessage {
  type: "names";
  names: Array<{ id: string; name: string }>;
}

/** 1人ぶんの、前回から変わったところ（はじめて送るときは全部。ほかの人には見た目に使うものだけ） */
export type PlayerPatch = { id: string } & Partial<PlayerStateView>;

/** 敵1体ぶんの、前回から変わったところ（はじめて送るときは全部） */
export type EnemyPatch = { id: string } & Partial<Omit<EnemySnapshot, "id">>;

/**
 * 一定間隔で届く、近くの人・敵・落ちているアイテムの状態（その人ごとに作る）。
 * 送る量を減らすため、近く（VIEW_RADIUS_M 以内）のものの、前回から変わったところだけが入る。
 * 何も変わっていなければ届かない。client は shared の WorldStateCache で組み立て直す
 */
export interface StateMessage {
  type: "state";
  /** server の計算の回数（同じ配信かどうかを見分けるのに使う） */
  tick: number;
  /** true なら、これまでに受け取った状態を捨てて、これだけで作り直す（入室した直後など） */
  full?: true;
  /** 新しく見えた人と、変わった人（変わったところだけ） */
  players?: PlayerPatch[];
  enemies?: EnemyPatch[];
  /** 新しく見えた落ちているアイテム（落ちたアイテムは動かないので、はじめの1回だけ） */
  drops?: DropSnapshot[];
  /** 見えなくなった（遠くへ行った・いなくなった・拾われた）人・敵・アイテムの id */
  gone?: string[];
  /** 前回の配信のあとに当たった攻撃（当たった相手が見えているものだけ） */
  hits?: HitEvent[];
  /** 前回の配信のあとに拾われたアイテム（拾った人が見えているものだけ） */
  pickups?: PickupEvent[];
}

/** 自分の持ち物の一覧（自分にだけ届く。入室したときと、変わったときに届く） */
export interface InventoryMessage {
  type: "inventory";
  items: InventoryEntry[];
}

/** 自分の装備（着けているものと、袋の中身）。自分にだけ届く。入室したときと、変わったときに届く */
export interface EquipmentView {
  equipment: Record<EquipSlot, EquipSave | null>;
  gear: EquipSave[];
  /** 強化に続けて失敗した回数 */
  enhanceFails: number;
  /** 鍛冶（生産）のレベルと経験値 */
  smithing: LevelSave;
  /** 使えるレシピ */
  recipes: RecipeId[];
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

/** 触れたことのある転移の石碑（自分にだけ届く。入室したときと、新しく触れたときに届く） */
export interface StelesMessage {
  type: "steles";
  known: SteleId[];
  /** 今回新しく触れた石碑（入室したときは付かない） */
  learned?: SteleId;
}

/** 石碑での移動の結果（頼んだ人にだけ届く。移動できたら、位置は状態のメッセージで変わる） */
export type WarpResultMessage = { type: "warpResult" } & ({ ok: true; to: SteleId } | { ok: false; reason: WarpFailReason });

/**
 * 洞窟に入れたか（頼んだ人にだけ届く）。ok なら、外の部屋はこの接続を切るので、
 * client は洞窟の部屋（CAVE_PATH?id=cave）へつなぎ直す。記録はその洞窟に預けられている
 */
export type CaveEnterMessage = { type: "caveEnter" } & ({ ok: true; cave: string } | { ok: false; reason: CaveEnterFailReason });

/** 洞窟の今の様子（洞窟の中の人にだけ届く。入ったときと、変わったときに届く） */
export interface CaveStatusMessage {
  type: "cave";
  /** 族長を倒したか（宝箱と、最奥の帰り道の光が出る） */
  cleared: boolean;
  /** 自分が宝箱を開けたか */
  opened: boolean;
}

/** 宝箱を開けて手に入れたもの（開けた人にだけ届く）。recipe は覚えたレシピ（もう全部覚えていたら付かない） */
export interface ChestMessage {
  type: "chest";
  items: InventoryEntry[];
  recipe?: RecipeId;
}

/**
 * 洞窟から出られたか（頼んだ人にだけ届く）。ok なら、記録はもう外の部屋に返してあるので、
 * client は外の部屋へつなぎ直す（洞窟の入口の前に立つ）
 */
export type CaveLeaveMessage = { type: "caveLeave" } & ({ ok: true } | { ok: false; reason: CaveLeaveFailReason });

/** 洞窟の部屋に入れない（記録がその洞窟に預けられていない）。このあと接続は切れるので、外の部屋へ戻る */
export interface CaveDeniedMessage {
  type: "caveDenied";
}

export type ServerMessage =
  | CaveEnterMessage
  | CaveStatusMessage
  | ChestMessage
  | CaveLeaveMessage
  | CaveDeniedMessage
  | StelesMessage
  | WarpResultMessage
  | WelcomeMessage
  | StateMessage
  | InventoryMessage
  | NamesMessage
  | EquipmentMessage
  | EnhanceResultMessage
  | CraftStartedMessage
  | CraftResultMessage;

/** client から見た部屋全体の状態（キーは id） */
export interface WorldStateView {
  players: ReadonlyMap<string, PlayerStateView>;
  enemies: readonly EnemySnapshot[];
  drops: readonly DropSnapshot[];
  hits: readonly HitEvent[];
  pickups: readonly PickupEvent[];
}
