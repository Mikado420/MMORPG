// client と server のやりとりで使う名前と形（WebSocket で JSON を送る）

import type { Element } from "./combat.js";
import type { EnemyAct, EnemyKind } from "./enemyDefs.js";
import type {
  CaveDeniedMessage,
  CaveEnterMessage,
  CaveLeaveMessage,
  CaveStatusMessage,
  ChestMessage,
  EnterCaveMessage,
  LeaveCaveMessage,
  StruggleMessage,
} from "./caveNet.js";
import type { BrewFinishMessage, BrewResultMessage, BrewStartMessage, BrewStartedMessage } from "./brewNet.js";
import type {
  ChangeJobMessage,
  CookFinishMessage,
  CookResultMessage,
  CookStartMessage,
  CookStartedMessage,
  CraftFinishMessage,
  CraftResultMessage,
  CraftStartMessage,
  CraftStartedMessage,
  EnhanceMessage,
  EnhanceResultMessage,
  EquipMessage,
  EquipmentMessage,
  JobResultMessage,
  StelesMessage,
  UnequipMessage,
  WarpMessage,
  WarpResultMessage,
} from "./gearNet.js";
import type { InventoryEntry, ItemId } from "./items.js";
import type { PoiFinishMessage, PoiResultMessage, PoiStartedMessage, PoiStateMessage, PoiUseMessage, ShardClaimMessage, ShardClaimResultMessage, ShardPickMessage, ShardResultMessage, ShopBuyMessage, ShopResultMessage, ShopSellMessage, UseItemMessage } from "./poiNet.js";
import type { JobId } from "./save.js";
import type { SkillResetMessage, SkillResultMessage, SkillSlotMessage, SkillUpMessage } from "./skillNet.js";
import type { StatAllocMessage, StatResetMessage, StatResultMessage } from "./statNet.js";
import type { IssueTransferMessage, TransferCodeMessage } from "./transfer.js";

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
  /** この回に使いたいスキルの枠の番号（1〜SKILL_SLOT_COUNT。使うときだけ付ける） */
  skill?: number;
  /** 溜めて使うスキルのときだけ付ける、溜めた段階（0〜2） */
  charge?: number;
  /** 攻撃の自動追従を切にしているときだけ false を付ける */
  aim?: boolean;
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
  /** いまの速さと、同じ方向へ動き続けている時間（本人の予測のやり直しに使う） */
  speed: number;
  dashTime: number;
  /** 冷たい霧で動きが遅くなっている残り時間（秒）。遅くなっていなければ 0（本人の予測のやり直しに使う。server はいつも入れて送る） */
  slowLeft?: number;
  /** 蔦に拘束されている残り時間（秒）。拘束されていなければ 0（本人の予測のやり直しに使う。server はいつも入れて送る） */
  holdLeft?: number;
  hp: number;
  maxHp: number;
  /** 倒れているとき、復活までの残り時間（秒）。生きていれば 0 */
  respawnLeft: number;
  /** 毒の残り時間（秒。切り上げた整数）。毒でなければ 0（server はいつも入れて送る） */
  poison?: number;
  /** 戦いの行進曲で攻撃力が上がっている残り時間（秒。切り上げた整数）。上がっていなければ 0（server はいつも入れて送る。ほかの人にも届く） */
  march?: number;
  /** 隠密の残り時間（秒。切り上げた整数）。隠密でなければ 0（server はいつも入れて送る。ほかの人にも届く） */
  stealth?: number;
  /** 呼んでいる精霊（ビット：1 火の小精霊、2 地の守護精霊）。いなければ 0（server はいつも入れて送る。ほかの人にも届く） */
  spirit?: number;
  /** 聖職者の演奏の残り時間（秒）。演奏中はゆっくり動く（本人の予測のやり直しに使う。server はいつも入れて送る） */
  playLeft?: number;
  /** 今の職業（見た目と、攻撃・スキルの動きが変わる） */
  job: JobId;
  /** 持っている武器の段階（0：最初の武器、1〜5：上位の武器。見た目が変わる。server はいつも入れて送る） */
  weaponTier?: number;
  /** 今の職業のレベルと、今のレベルでたまっている経験値 */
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
  /** 岩に化けているか（待ち伏せする敵だけに付く。1 なら岩の姿） */
  hide?: 0 | 1;
  /** 尾の薙ぎ払いを構えているか（尾のある敵だけに付く。1 なら薙ぎ払いの構え） */
  tail?: 0 | 1;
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
  /** 敵の弱点（遺跡の番人の背中）に当たって、ダメージが増えた */
  weak?: true;
  /** 毒で減った（attackerId は "poison"） */
  poison?: true;
  /** 魔法を跳ね返されて、撃った人が受けた（attackerId は跳ね返した敵、targetId は撃った人） */
  reflect?: true;
  /** 会心（ダメージが増えた。数字を大きく・金色で出す） */
  crit?: true;
  /** スキルで当てた（1 スキル、2 大技＝通常攻撃の6倍以上の1回）。数字を大きく別の色で出す */
  skill?: 1 | 2;
  /** スキルの属性（無属性なら付かない。当たった所に出す光の色） */
  element?: Element;
  /** プレイヤーが敵の攻撃を避けた（damage は 0。「回避」と出す） */
  evade?: true;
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

export type ClientMessage =
  | EnterCaveMessage
  | LeaveCaveMessage
  | StruggleMessage
  | IssueTransferMessage
  | WarpMessage
  | PoiUseMessage
  | PoiFinishMessage
  | ShardPickMessage
  | ShardClaimMessage
  | ShopBuyMessage
  | ShopSellMessage
  | UseItemMessage
  | ChangeJobMessage
  | InputMessage
  | HelloMessage
  | RenameMessage
  | EquipMessage
  | UnequipMessage
  | EnhanceMessage
  | CraftStartMessage
  | CraftFinishMessage
  | CookStartMessage
  | CookFinishMessage
  | BrewStartMessage
  | BrewFinishMessage
  | SkillUpMessage
  | SkillSlotMessage
  | SkillResetMessage
  | StatAllocMessage
  | StatResetMessage;

// ---- server → client ----

/** 入室した直後に1回だけ届く。自分の id と、合言葉（端末に保存する）と名前を知らせる */
export interface WelcomeMessage {
  type: "welcome";
  id: string;
  token: string;
  name: string;
  /** サーバーの時計（ミリ秒）。昼と夜の時刻をどの端末でも同じにするために使う */
  serverTime: number;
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
  /** 持っているゴールド */
  gold: number;
}

export type ServerMessage =
  | TransferCodeMessage
  | CaveEnterMessage
  | CaveStatusMessage
  | ChestMessage
  | CaveLeaveMessage
  | CaveDeniedMessage
  | StelesMessage
  | PoiStartedMessage
  | PoiResultMessage
  | PoiStateMessage
  | ShardResultMessage
  | ShardClaimResultMessage
  | ShopResultMessage
  | WarpResultMessage
  | JobResultMessage
  | WelcomeMessage
  | StateMessage
  | InventoryMessage
  | NamesMessage
  | EquipmentMessage
  | EnhanceResultMessage
  | CraftStartedMessage
  | CraftResultMessage
  | CookStartedMessage
  | CookResultMessage
  | BrewStartedMessage
  | BrewResultMessage
  | SkillResultMessage
  | StatResultMessage;

/** client から見た部屋全体の状態（キーは id） */
export interface WorldStateView {
  players: ReadonlyMap<string, PlayerStateView>;
  enemies: readonly EnemySnapshot[];
  drops: readonly DropSnapshot[];
  hits: readonly HitEvent[];
  pickups: readonly PickupEvent[];
}
