import { NET_STATS_INTERVAL_MS } from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { NetStats, utf8Length } from "./netStats.js";

describe("送信量の記録", () => {
  it("UTF-8 のバイト数を数える", () => {
    expect(utf8Length('{"x":1}')).toBe(7);
    expect(utf8Length("冒険者")).toBe(9);
    expect(utf8Length("é")).toBe(2);
    expect(utf8Length("😀")).toBe(4);
    expect(utf8Length("冒険者")).toBe(new TextEncoder().encode("冒険者").length);
  });

  it("間隔がたったら、1人あたりと合計の1秒あたりのバイト数を出す", () => {
    const stats = new NetStats();
    const log = console.log;
    console.log = () => {};
    try {
      expect(stats.tick(1000, 2)).toBeNull();
      stats.count("a".repeat(500));
      stats.count("b".repeat(500));
      const r = stats.tick(1000 + NET_STATS_INTERVAL_MS, 2);
      expect(r).not.toBeNull();
      const sec = NET_STATS_INTERVAL_MS / 1000;
      expect(r!.total).toBe(Math.round(1000 / sec));
      expect(r!.perClient).toBe(Math.round(1000 / sec / 2));
      // 数え直している
      stats.count("c".repeat(100));
      expect(stats.tick(1000 + NET_STATS_INTERVAL_MS * 2, 1)!.total).toBe(Math.round(100 / sec));
    } finally {
      console.log = log;
    }
  });
});
