// client と server のやりとりで使う名前と形

/** client → server のメッセージ名 */
export const MSG_INPUT = "input";

/** 移動の計算1回ぶんの入力（client → server） */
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

/** server が配るルーム全体の状態（client から見える形） */
export interface WorldStateView {
  players: {
    readonly size: number;
    forEach(cb: (player: PlayerStateView, sessionId: string) => void): void;
    get(sessionId: string): PlayerStateView | undefined;
  };
}
