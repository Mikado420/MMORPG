import { SAVE_TOKEN_BYTES, migrateSave, type PlayerSave } from "@mmorpg/shared";

/**
 * SQL を実行できるもの（Durable Object の ctx.storage.sql。テストでは node:sqlite で代わりをする）。
 * 使うところだけを書き出している
 */
export interface SqlLike {
  exec(query: string, ...bindings: Array<string | number | null>): { toArray(): Array<Record<string, unknown>> };
}

/**
 * プレイヤーの記録の保存場所（Durable Object の SQLite）。
 * 1人1行で、合言葉をキーに、記録を JSON のまま入れる（版の番号は JSON の中にある）
 */
export class PlayerStore {
  constructor(private sql: SqlLike) {
    sql.exec(
      `CREATE TABLE IF NOT EXISTS players (
        token TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
    );
  }

  /** 合言葉の記録を読み、今の版の形に読み替える。なければ（または読めなければ）null */
  load(token: string): PlayerSave | null {
    const row = this.sql.exec("SELECT data FROM players WHERE token = ?", token).toArray()[0];
    if (!row || typeof row.data !== "string") return null;
    try {
      return migrateSave(JSON.parse(row.data));
    } catch {
      console.error("[PlayerStore] 記録が壊れていて読めません");
      return null;
    }
  }

  /** 記録を書き込む（なければ作る） */
  save(token: string, save: PlayerSave): void {
    this.sql.exec(
      `INSERT INTO players (token, data, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(token) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      token,
      JSON.stringify(save),
      Date.now(),
    );
  }

  /** まだ使われていない、新しい合言葉を作る */
  issueToken(): string {
    for (;;) {
      const token = randomToken();
      if (this.sql.exec("SELECT 1 FROM players WHERE token = ?", token).toArray().length === 0) return token;
    }
  }
}

/** 乱数から合言葉を作る（URL に入れても困らない base64url の文字だけ） */
function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(SAVE_TOKEN_BYTES));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
