// client と server のやりとりで使う名前と形（WebSocket で JSON を送る）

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
  /** server が最後に処理した入力の seq */
  lastSeq: number;
}

/** 状態のメッセージに入る1人ぶん */
export interface PlayerSnapshot extends PlayerStateView {
  id: string;
}

/** 敵の種類（今は訓練用のかかしだけ） */
export type EnemyKind = "scarecrow";

/** server が配る敵1体ぶんの状態 */
export interface EnemySnapshot {
  id: string;
  kind: EnemyKind;
  x: number;
  z: number;
  facing: number;
  hp: number;
  maxHp: number;
}

/** 攻撃が当たったことの知らせ（ダメージの数字を出すのに使う） */
export interface HitEvent {
  /** 攻撃したプレイヤーの id */
  attackerId: string;
  /** 当たった相手の id（敵またはプレイヤー） */
  targetId: string;
  damage: number;
  /** 当たったあとの相手の HP */
  hp: number;
}

// ---- client → server ----

/** 入力をいくつかまとめて送る（送る回数を減らすため） */
export interface InputMessage {
  type: "input";
  inputs: PlayerInput[];
}

export type ClientMessage = InputMessage;

// ---- server → client ----

/** 入室した直後に1回だけ届く。自分の id を知らせる */
export interface WelcomeMessage {
  type: "welcome";
  id: string;
}

/** 一定間隔で届く、部屋にいる全員と敵の状態 */
export interface StateMessage {
  type: "state";
  players: PlayerSnapshot[];
  enemies: EnemySnapshot[];
  /** 前回の配信のあとに当たった攻撃 */
  hits: HitEvent[];
}

export type ServerMessage = WelcomeMessage | StateMessage;

/** client から見た部屋全体の状態（キーは id） */
export interface WorldStateView {
  players: ReadonlyMap<string, PlayerStateView>;
  enemies: readonly EnemySnapshot[];
  hits: readonly HitEvent[];
}
