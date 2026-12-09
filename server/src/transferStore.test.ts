import {
  TRANSFER_FAIL_WINDOW_MS,
  TRANSFER_GLOBAL_MAX_FAILS,
  TRANSFER_MAX_FAILS,
  formatTransferCode,
  normalizeTransferCode,
} from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { memorySql } from "../test/memorySql.js";
import { TransferStore, hashTransferCode } from "./transferStore.js";

/** どの発行とも合わない（形は正しい）コード */
const WRONG = "ZZZZZZZZZZZZ";

describe("引き継ぎコードの保存", () => {
  it("発行したコードで、その合言葉が見つかる（区切りや小文字でもよい）", async () => {
    const store = new TransferStore(memorySql());
    const code = await store.issue("token-a");
    expect(normalizeTransferCode(code)).toBe(code);
    expect(await store.redeem(code, "1.1.1.1")).toEqual({ ok: true, token: "token-a" });
    expect(await store.redeem(formatTransferCode(code).toLowerCase(), "1.1.1.1")).toEqual({ ok: true, token: "token-a" });
  });

  it("コードはそのままの文字列では保存しない（ハッシュだけ）", async () => {
    const sql = memorySql();
    const store = new TransferStore(sql);
    const code = await store.issue("token-a");
    const rows = sql.exec("SELECT hash, token FROM transfer_codes").toArray();
    expect(rows).toEqual([{ hash: await hashTransferCode(code), token: "token-a" }]);
    expect(JSON.stringify(sql.exec("SELECT * FROM transfer_codes").toArray())).not.toContain(code);
  });

  it("保存データを全部捨てる前（版の欄がなかった表）のコードは、古いデータのため使えない（間違いには数えない）", async () => {
    const sql = memorySql();
    sql.exec("CREATE TABLE transfer_codes (hash TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL)");
    const old = "ABCDEFGHJKLM";
    sql.exec("INSERT INTO transfer_codes (hash, token, created_at) VALUES (?, ?, ?)", await hashTransferCode(old), "token-old", 0);
    const store = new TransferStore(sql);
    for (let i = 0; i < TRANSFER_MAX_FAILS + 1; i++) expect(await store.redeem(old, "1.1.1.1")).toEqual({ ok: false, reason: "old" });
    // 発行し直したコードは使える
    const fresh = await store.issue("token-old");
    expect(await store.redeem(fresh, "1.1.1.1")).toEqual({ ok: true, token: "token-old" });
  });

  it("再発行すると、古いコードは使えなくなる（ほかの人のコードはそのまま）", async () => {
    const store = new TransferStore(memorySql());
    const old = await store.issue("token-a");
    const other = await store.issue("token-b");
    const fresh = await store.issue("token-a");
    expect(fresh).not.toBe(old);
    expect(await store.redeem(old, "1.1.1.1")).toEqual({ ok: false, reason: "wrong" });
    expect(await store.redeem(fresh, "1.1.1.1")).toEqual({ ok: true, token: "token-a" });
    expect(await store.redeem(other, "1.1.1.1")).toEqual({ ok: true, token: "token-b" });
  });

  it("形の違うコードは、間違えた回数に数えない", async () => {
    const store = new TransferStore(memorySql());
    const code = await store.issue("token-a");
    for (let i = 0; i < TRANSFER_MAX_FAILS + 2; i++) {
      expect(await store.redeem("ABC", "1.1.1.1")).toEqual({ ok: false, reason: "invalid" });
    }
    expect(await store.redeem(code, "1.1.1.1")).toEqual({ ok: true, token: "token-a" });
  });

  it("同じ接続元が間違えすぎると、正しいコードでもしばらく受け付けない。時間がたつと戻る", async () => {
    const store = new TransferStore(memorySql());
    const code = await store.issue("token-a");
    const t0 = 1_000_000;
    for (let i = 0; i < TRANSFER_MAX_FAILS; i++) {
      expect(await store.redeem(WRONG, "1.1.1.1", t0 + i)).toEqual({ ok: false, reason: "wrong" });
    }
    expect(await store.redeem(code, "1.1.1.1", t0 + 100)).toEqual({ ok: false, reason: "locked" });
    // ほかの接続元は使える
    expect(await store.redeem(code, "2.2.2.2", t0 + 100)).toEqual({ ok: true, token: "token-a" });
    // 数える時間がたてば、また使える
    expect(await store.redeem(code, "1.1.1.1", t0 + TRANSFER_FAIL_WINDOW_MS)).toEqual({ ok: true, token: "token-a" });
  });

  it("同時に届いた試しも、回数の制限をすり抜けない", async () => {
    const store = new TransferStore(memorySql());
    const results = await Promise.all(Array.from({ length: TRANSFER_MAX_FAILS * 3 }, () => store.redeem(WRONG, "1.1.1.1")));
    expect(results.filter((r) => !r.ok && r.reason === "wrong")).toHaveLength(TRANSFER_MAX_FAILS);
    expect(results.filter((r) => !r.ok && r.reason === "locked")).toHaveLength(TRANSFER_MAX_FAILS * 2);
  });

  it("全体で間違えすぎると、どの接続元からもしばらく受け付けない", async () => {
    const store = new TransferStore(memorySql());
    const code = await store.issue("token-a");
    for (let i = 0; i < TRANSFER_GLOBAL_MAX_FAILS; i++) {
      // 接続元を毎回変えて、接続元ごとの制限にはかからないようにする
      expect(await store.redeem(WRONG, `10.0.${Math.floor(i / 256)}.${i % 256}`, 1000)).toEqual({ ok: false, reason: "wrong" });
    }
    expect(await store.redeem(code, "9.9.9.9", 1000)).toEqual({ ok: false, reason: "locked" });
    expect(await store.redeem(code, "9.9.9.9", 1000 + TRANSFER_FAIL_WINDOW_MS)).toEqual({ ok: true, token: "token-a" });
  });
});
