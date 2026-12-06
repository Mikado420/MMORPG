import { DatabaseSync } from "node:sqlite";
import { CAVE_JOIN_WINDOW_MS, CAVE_MAX_PLAYERS } from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { CaveLeases } from "./caveLeases.js";
import { CaveRegistry } from "./caveRegistry.js";
import type { SqlLike } from "./playerStore.js";

// Durable Object の SQLite の代わりに、Node.js の SQLite（メモリの中だけ）を使う
function memorySql(): SqlLike {
  const db = new DatabaseSync(":memory:");
  return {
    exec(query, ...bindings) {
      const stmt = db.prepare(query);
      const rows = /^\s*(SELECT|WITH)/i.test(query) ? stmt.all(...bindings) : (stmt.run(...bindings), []);
      return { toArray: () => rows as Array<Record<string, unknown>> };
    },
  };
}

describe("洞窟に預けた記録の控え", () => {
  it("預けた洞窟だけが返せる。返したあとはどの洞窟も返せない", () => {
    const leases = new CaveLeases(memorySql());
    expect(leases.caveOf("t")).toBeNull();
    leases.lend("t", "cave-1");
    expect(leases.caveOf("t")).toBe("cave-1");
    expect(leases.giveBack("t", "cave-2", false, 0)).toBe(false);
    expect(leases.caveOf("t")).toBe("cave-1");
    expect(leases.giveBack("t", "cave-1", false, 0)).toBe(true);
    expect(leases.caveOf("t")).toBeNull();
    expect(leases.giveBack("t", "cave-1", false, 0)).toBe(false);
  });

  it("出口から出たときだけ、決まった時間のうちに一度だけ入口の前に戻る", () => {
    const leases = new CaveLeases(memorySql());
    leases.lend("t", "c");
    // 預けている間は戻る印はない
    expect(leases.takeReturn("t", 0, 1000)).toBe(false);
    expect(leases.caveOf("t")).toBe("c");
    leases.giveBack("t", "c", true, 100);
    expect(leases.takeReturn("t", 500, 1000)).toBe(true);
    expect(leases.takeReturn("t", 500, 1000)).toBe(false);
    // 時間が過ぎたら王都
    leases.lend("t", "c");
    leases.giveBack("t", "c", true, 100);
    expect(leases.takeReturn("t", 5000, 1000)).toBe(false);
    // 切れて返したとき（exited でない）は印を残さない
    leases.lend("t", "c");
    leases.giveBack("t", "c", false, 100);
    expect(leases.takeReturn("t", 200, 1000)).toBe(false);
  });

  it("外の部屋が取り戻したら、預けていた洞窟からは返せない", () => {
    const leases = new CaveLeases(memorySql());
    leases.lend("t", "c");
    leases.reclaim("t");
    expect(leases.caveOf("t")).toBeNull();
    expect(leases.giveBack("t", "c", true, 0)).toBe(false);
  });
});

describe("開いている洞窟の一覧", () => {
  const ids = () => {
    let n = 0;
    return () => `cave-${++n}`;
  };

  it("開いたときに入口のそばにいた仲間は同じ洞窟に入り、ほかの人は別の洞窟になる", () => {
    const reg = new CaveRegistry(ids());
    const a = reg.pick("A", ["A", "B"], 0);
    expect(reg.pick("B", [], 10)).toBe(a);
    expect(reg.pick("C", [], 20)).not.toBe(a);
  });

  it("誰もいなくなって片付けた洞窟には、もう入れない", () => {
    const reg = new CaveRegistry(ids());
    const a = reg.pick("A", ["B"], 0);
    reg.close(a);
    expect(reg.has(a)).toBe(false);
    expect(reg.pick("B", [], 10)).not.toBe(a);
  });

  it("満員なら、招かれていても新しい洞窟を開く。古い洞窟は忘れる", () => {
    const reg = new CaveRegistry(ids());
    const friends = Array.from({ length: CAVE_MAX_PLAYERS + 1 }, (_, i) => `P${i}`);
    const a = reg.pick("P0", friends, 0);
    for (let i = 1; i < CAVE_MAX_PLAYERS; i++) expect(reg.pick(`P${i}`, [], 0)).toBe(a);
    expect(reg.pick(`P${CAVE_MAX_PLAYERS}`, [], 0)).not.toBe(a);
    // 入っていた人は、入り直しても同じ洞窟
    expect(reg.pick("P1", [], 0)).toBe(a);
    reg.pick("X", [], CAVE_JOIN_WINDOW_MS + 1);
    expect(reg.has(a)).toBe(false);
  });
});
