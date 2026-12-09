import {
  TRANSFER_CODE_LENGTH,
  TRANSFER_FAIL_WINDOW_MS,
  TRANSFER_GLOBAL_MAX_FAILS,
  TRANSFER_MAX_FAILS,
  SAVE_MIN_VERSION,
  SAVE_VERSION,
  normalizeTransferCode,
  transferCodeFromBytes,
  type TransferResult,
} from "@mmorpg/shared";
import type { SqlLike } from "./playerStore.js";

/** 全体の、間違えた回数を数えるキー */
const GLOBAL_KEY = "*";

/** 文字列の SHA-256 を16進数で返す */
async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** コードを保存する形（そのままの文字列ではなく、ハッシュにする） */
export const hashTransferCode = (code: string): Promise<string> => sha256(`transfer-code:${code}`);

/** 接続元（IP）を数えるときのキー（IP をそのまま残さない） */
const sourceKey = async (source: string): Promise<string> => `ip:${await sha256(`transfer-source:${source}`)}`;

/**
 * 引き継ぎコードの保存場所（外の部屋の SQLite）。1つの合言葉に、使えるコードは1つだけ。
 * 間違ったコードを試した回数を、接続元ごとと全体で数え、多すぎるとしばらく受け付けない
 */
export class TransferStore {
  constructor(private sql: SqlLike) {
    sql.exec(
      `CREATE TABLE IF NOT EXISTS transfer_codes (
        hash TEXT PRIMARY KEY,
        token TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL,
        save_version INTEGER NOT NULL DEFAULT 0
      )`,
    );
    // 版の欄がなかったころの表には足す（それまでのコードは版0。古いデータのため使えない）
    const cols = sql.exec("PRAGMA table_info(transfer_codes)").toArray();
    if (!cols.some((c) => c.name === "save_version")) {
      sql.exec("ALTER TABLE transfer_codes ADD COLUMN save_version INTEGER NOT NULL DEFAULT 0");
    }
    sql.exec(
      `CREATE TABLE IF NOT EXISTS transfer_fails (
        key TEXT PRIMARY KEY,
        count INTEGER NOT NULL,
        window_start INTEGER NOT NULL
      )`,
    );
  }

  /** その合言葉の新しいコードを発行する（前のコードは使えなくなる） */
  async issue(token: string, now = Date.now()): Promise<string> {
    for (;;) {
      const code = transferCodeFromBytes(crypto.getRandomValues(new Uint8Array(TRANSFER_CODE_LENGTH)));
      const hash = await hashTransferCode(code);
      // ハッシュを作るのを待ったあとは、確かめてから書くまでを続けて行う（途中でほかの処理が入らないように）
      if (this.sql.exec("SELECT 1 FROM transfer_codes WHERE hash = ?", hash).toArray().length > 0) continue;
      this.sql.exec("DELETE FROM transfer_codes WHERE token = ?", token);
      this.sql.exec(
        "INSERT INTO transfer_codes (hash, token, created_at, save_version) VALUES (?, ?, ?, ?)",
        hash,
        token,
        now,
        SAVE_VERSION,
      );
      return code;
    }
  }

  /**
   * コードから合言葉を探す。source は接続元（IP）。
   * 形が違うコードは数えない。見つからなければ、接続元と全体の間違えた回数を1つ増やす
   */
  async redeem(rawCode: unknown, source: string, now = Date.now()): Promise<TransferResult> {
    const code = normalizeTransferCode(rawCode);
    const key = await sourceKey(source);
    const hash = code ? await hashTransferCode(code) : null;
    // ここから先は待たずに続けて行う（同時に届いた試しが、回数の制限をすり抜けないように）
    if (this.locked(key, TRANSFER_MAX_FAILS, now) || this.locked(GLOBAL_KEY, TRANSFER_GLOBAL_MAX_FAILS, now)) {
      return { ok: false, reason: "locked" };
    }
    if (!hash) return { ok: false, reason: "invalid" };
    const row = this.sql.exec("SELECT token, save_version FROM transfer_codes WHERE hash = ?", hash).toArray()[0];
    if (row && typeof row.token === "string") {
      // 保存データを全部捨てる前のコードは使えない（間違いには数えない）
      if (Number(row.save_version) < SAVE_MIN_VERSION) return { ok: false, reason: "old" };
      return { ok: true, token: row.token };
    }
    this.countFail(key, now);
    this.countFail(GLOBAL_KEY, now);
    return { ok: false, reason: "wrong" };
  }

  /** 間違えた回数が上限に達しているか（数える時間を過ぎていれば数えない） */
  private locked(key: string, max: number, now: number): boolean {
    const row = this.sql.exec("SELECT count, window_start FROM transfer_fails WHERE key = ?", key).toArray()[0];
    if (!row) return false;
    if (now - Number(row.window_start) >= TRANSFER_FAIL_WINDOW_MS) return false;
    return Number(row.count) >= max;
  }

  /** 間違えた回数を1つ増やす（数える時間を過ぎていれば、1から数え直す）。古い記録は消す */
  private countFail(key: string, now: number): void {
    this.sql.exec("DELETE FROM transfer_fails WHERE window_start <= ?", now - TRANSFER_FAIL_WINDOW_MS);
    this.sql.exec(
      `INSERT INTO transfer_fails (key, count, window_start) VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET count = count + 1`,
      key,
      now,
    );
  }
}
