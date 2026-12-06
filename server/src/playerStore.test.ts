import { DatabaseSync } from "node:sqlite";
import { SAVE_VERSION, expToNext, isSaveToken } from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { PlayerProgress } from "./playerProgress.js";
import { PlayerStore, type SqlLike } from "./playerStore.js";

// Durable Object の SQLite の代わりに、Node.js の SQLite（メモリの中だけ）を使う
function memorySql(): SqlLike & { db: DatabaseSync } {
  const db = new DatabaseSync(":memory:");
  return {
    db,
    exec(query, ...bindings) {
      const stmt = db.prepare(query);
      const rows = /^\s*(SELECT|WITH)/i.test(query) ? stmt.all(...bindings) : (stmt.run(...bindings), []);
      return { toArray: () => rows as Array<Record<string, unknown>> };
    },
  };
}

describe("プレイヤーの記録の保存", () => {
  it("保存したレベル・経験値・持ち物・名前を、そのまま読み込める", () => {
    const store = new PlayerStore(memorySql());
    const token = store.issueToken();
    expect(isSaveToken(token)).toBe(true);

    const p = new PlayerProgress();
    p.gainExp(expToNext(1) + expToNext(2) + 3);
    p.addItem("slime_jelly", 4);
    p.addItem("rabbit_fur", 1);
    p.rename("ゆうしゃ");
    store.save(token, p.toSave());

    const loaded = new PlayerProgress(store.load(token)!);
    expect(loaded.level).toBe(3);
    expect(loaded.exp).toBe(3);
    expect(loaded.inventory()).toEqual(p.inventory());
    expect(loaded.name).toBe("ゆうしゃ");
    expect(loaded.dirty).toBe(false);
  });

  it("上書きすると新しい記録になり、知らない合言葉は null", () => {
    const store = new PlayerStore(memorySql());
    const token = store.issueToken();
    const p = new PlayerProgress();
    store.save(token, p.toSave());
    p.addItem("beast_meat", 2);
    store.save(token, p.toSave());
    expect(store.load(token)!.items).toEqual([{ item: "beast_meat", count: 2 }]);
    expect(store.load(store.issueToken())).toBeNull();
  });

  it("古い版で保存された記録は、読み込むときに今の版に読み替える", () => {
    const sql = memorySql();
    const store = new PlayerStore(sql);
    sql.exec(
      "INSERT INTO players (token, data, updated_at) VALUES (?, ?, ?)",
      "old",
      JSON.stringify({ level: 5, exp: 2, items: [{ item: "slime_jelly", count: 9 }] }),
      0,
    );
    const save = store.load("old")!;
    expect(save.version).toBe(SAVE_VERSION);
    expect(save.jobs.swordsman).toEqual({ level: 5, exp: 2 });
    expect(save.items).toEqual([{ item: "slime_jelly", count: 9 }]);
  });

  it("壊れた記録は読まない", () => {
    const sql = memorySql();
    const store = new PlayerStore(sql);
    sql.exec("INSERT INTO players (token, data, updated_at) VALUES (?, ?, ?)", "bad", "{oops", 0);
    expect(store.load("bad")).toBeNull();
  });

  it("経験値・持ち物・名前が変わったら、保存が必要になる", () => {
    const p = new PlayerProgress();
    expect(p.dirty).toBe(false);
    p.gainExp(1);
    expect(p.dirty).toBe(true);
    p.dirty = false;
    p.gainExp(0);
    expect(p.dirty).toBe(false);
    p.addItem("slime_jelly", 1);
    expect(p.dirty).toBe(true);
    p.dirty = false;
    p.rename(p.name);
    expect(p.dirty).toBe(false);
    p.rename("べつの名前");
    expect(p.dirty).toBe(true);
  });
});
