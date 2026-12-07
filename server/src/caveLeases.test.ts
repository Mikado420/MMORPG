import { CAVE_JOIN_WINDOW_MS, CAVE_MAX_PLAYERS, dungeonOfCaveId, isCaveId } from "@mmorpg/shared";
import { memorySql } from "../test/memorySql.js";
import { describe, expect, it } from "vitest";
import { CaveLeases } from "./caveLeases.js";
import { CaveRegistry } from "./caveRegistry.js";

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

  it("出口から出たときだけ、決まった時間のうちに一度だけ、出てきた洞窟の入口の前に戻る", () => {
    const leases = new CaveLeases(memorySql());
    leases.lend("t", "c");
    // 預けている間は戻る印はない
    expect(leases.takeReturn("t", 0, 1000)).toBeNull();
    expect(leases.caveOf("t")).toBe("c");
    leases.giveBack("t", "c", true, 100);
    expect(leases.takeReturn("t", 500, 1000)).toBe("c");
    expect(leases.takeReturn("t", 500, 1000)).toBeNull();
    // 時間が過ぎたら王都
    leases.lend("t", "d2-c");
    leases.giveBack("t", "d2-c", true, 100);
    expect(leases.takeReturn("t", 5000, 1000)).toBeNull();
    // 切れて返したとき（exited でない）は印を残さない
    leases.lend("t", "c");
    leases.giveBack("t", "c", false, 100);
    expect(leases.takeReturn("t", 200, 1000)).toBeNull();
  });

  it("出てきた洞窟の列がない、前からの表も読める（列を足し、古い行は D1 の洞窟から出たものとして読む）", () => {
    const sql = memorySql();
    sql.exec("CREATE TABLE cave_leases (token TEXT PRIMARY KEY, cave TEXT, return_until INTEGER NOT NULL DEFAULT 0)");
    sql.exec("INSERT INTO cave_leases (token, cave, return_until) VALUES ('old', NULL, 100)");
    sql.exec("INSERT INTO cave_leases (token, cave, return_until) VALUES ('lent', 'c', 0)");
    const leases = new CaveLeases(sql);
    // 2回作っても列は1回だけ足す
    new CaveLeases(sql);
    expect(leases.takeReturn("old", 500, 1000)).toBe("");
    expect(leases.caveOf("lent")).toBe("c");
    leases.giveBack("lent", "c", true, 100);
    expect(leases.takeReturn("lent", 500, 1000)).toBe("c");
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

  it("ダンジョンごとに別の洞窟を開く。D2 の番号には印が付く", () => {
    const reg = new CaveRegistry(() => "0b9a7c1e-2f3d-4a5b-8c6d-7e8f9a0b1c2d");
    const d1 = reg.pick("A", ["A", "B"], 0);
    expect(d1).toBe("0b9a7c1e-2f3d-4a5b-8c6d-7e8f9a0b1c2d");
    const d2 = reg.pick("B", ["A", "B"], 0, "d2");
    expect(d2).toBe("d2-0b9a7c1e-2f3d-4a5b-8c6d-7e8f9a0b1c2d");
    expect(isCaveId(d2)).toBe(true);
    expect(dungeonOfCaveId(d2)).toBe("d2");
    expect(dungeonOfCaveId(d1)).toBe("d1");
    // 招かれていても、別のダンジョンの洞窟には入らない
    expect(reg.pick("A", [], 1, "d2")).toBe(d2);
    expect(reg.pick("B", [], 1)).toBe(d1);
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
