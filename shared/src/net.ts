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
  /** server が最後に処理した入力の seq */
  lastSeq: number;
}

/** 状態のメッセージに入る1人ぶん */
export interface PlayerSnapshot extends PlayerStateView {
  id: string;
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

/** 一定間隔で届く、部屋にいる全員の状態 */
export interface StateMessage {
  type: "state";
  players: PlayerSnapshot[];
}

export type ServerMessage = WelcomeMessage | StateMessage;

/** client から見た部屋全体の状態（キーは id） */
export interface WorldStateView {
  players: ReadonlyMap<string, PlayerStateView>;
}
