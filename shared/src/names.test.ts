import { describe, expect, it } from "vitest";
import { EQUIP_DEFS, ITEM_NAMES } from "./index.js";

describe("名前の付け直し（I1）", () => {
  it("すべてのアイテムと装備に名前があり、同じ名前が2つない", () => {
    const names = [...Object.values(ITEM_NAMES), ...Object.values(EQUIP_DEFS).map((e) => e.name)];
    for (const n of names) expect(n.trim().length).toBeGreaterThan(0);
    const dup = names.filter((n, i) => names.indexOf(n) !== i);
    expect(dup).toEqual([]);
  });

  it("古い名前が残っていない", () => {
    const text = [...Object.values(ITEM_NAMES), ...Object.values(EQUIP_DEFS).map((e) => e.name)].join("/");
    for (const old of ["回復薬", "獣肉", "猪牙", "粗末な鉄片", "猪王", "守護獣", "魔晶"]) expect(text).not.toContain(old);
    expect(text).not.toMatch(/(?<!青)銅の/);
  });
});
