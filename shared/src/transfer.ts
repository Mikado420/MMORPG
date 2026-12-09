// 引き継ぎコード（別の端末で同じキャラを遊ぶための、英数字12文字のコード）の決まりと、やりとりの形。
// コードは server が発行し、server にはそのままの文字列ではなく、ハッシュにして保存する

/** コードの文字数 */
export const TRANSFER_CODE_LENGTH = 12;

/**
 * コードに使う文字（英大文字と数字。見間違えやすい I・O・0・1 は使わない）。
 * 32文字なので、1文字＝5ビット。12文字で 60 ビット
 */
export const TRANSFER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** 見やすくするための区切り（4文字ごとに「-」を入れて見せる） */
export const TRANSFER_CODE_GROUP = 4;

/** 引き継ぎの受付の path（POST。本文は { code }。返事は TransferResult） */
export const TRANSFER_PATH = "/transfer";

/** 同じ接続元（IP）が間違ったコードを試せる回数（TRANSFER_FAIL_WINDOW_MS の間） */
export const TRANSFER_MAX_FAILS = 5;

/** 全体で間違ったコードを試せる回数（TRANSFER_FAIL_WINDOW_MS の間。多くの接続元から総当たりされないように） */
export const TRANSFER_GLOBAL_MAX_FAILS = 100;

/** 間違えた回数を数える時間の長さ（この時間がたつと数え直す） */
export const TRANSFER_FAIL_WINDOW_MS = 10 * 60 * 1000;

/** 引き継ぎの受付で読む本文の長さの上限（文字） */
export const TRANSFER_BODY_MAX = 200;

/**
 * 入力されたコードを決まった形（大文字・区切りなし）に直す。形が違えば null。
 * 小文字・空白・「-」は受け付ける
 */
export function normalizeTransferCode(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > TRANSFER_CODE_LENGTH * 3) return null;
  const code = raw.toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== TRANSFER_CODE_LENGTH) return null;
  for (const c of code) if (!TRANSFER_CODE_ALPHABET.includes(c)) return null;
  return code;
}

/** 見せるための形（「ABCD-EFGH-JKLM」） */
export function formatTransferCode(code: string): string {
  const groups: string[] = [];
  for (let i = 0; i < code.length; i += TRANSFER_CODE_GROUP) groups.push(code.slice(i, i + TRANSFER_CODE_GROUP));
  return groups.join("-");
}

/** 乱数の並び（0〜255）からコードを作る（TRANSFER_CODE_LENGTH 個以上いる） */
export function transferCodeFromBytes(bytes: ArrayLike<number>): string {
  if (bytes.length < TRANSFER_CODE_LENGTH) throw new Error("乱数が足りません");
  let code = "";
  // 32 は 256 を割り切るので、下の5ビットを使えば、どの文字も同じ確率で出る
  for (let i = 0; i < TRANSFER_CODE_LENGTH; i++) code += TRANSFER_CODE_ALPHABET[bytes[i]! % TRANSFER_CODE_ALPHABET.length];
  return code;
}

// ---- やりとりの形 ----

/** client → server（WebSocket）：引き継ぎコードを発行する（前のコードは使えなくなる） */
export interface IssueTransferMessage {
  type: "issueTransfer";
}

/** server → client（WebSocket）：発行した引き継ぎコード（頼んだ人にだけ届く。ok でなければ発行できなかった） */
export type TransferCodeMessage = { type: "transferCode" } & ({ ok: true; code: string } | { ok: false });

/**
 * 引き継ぎできなかった理由
 * - invalid：コードの形が違う（数えない）
 * - wrong：そのコードはない（間違えた回数に数える）
 * - locked：間違えすぎたので、しばらく受け付けない
 * - old：保存データを全部捨てる前（SAVE_MIN_VERSION より前）に発行したコード
 */
export type TransferFailReason = "invalid" | "wrong" | "locked" | "old";

/** 引き継ぎの受付（TRANSFER_PATH）の返事。ok なら、その合言葉を端末に保存して入る */
export type TransferResult = { ok: true; token: string } | { ok: false; reason: TransferFailReason };
