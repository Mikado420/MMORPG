import { describe, expect, it } from "vitest";
import {
  EQUIP_MAX_QUALITY,
  MAX_ITEM_STACK,
  MAX_LEVEL,
  PLAYER_NAME_MAX,
  SAVE_VERSION,
  defaultName,
  isSaveToken,
  migrateSave,
  newPlayerSave,
  sanitizeName,
} from "./index.js";

describe("保存データ", () => {
  it("今の版の記録は、そのまま読める", () => {
    const save = newPlayerSave("テスト");
    save.jobs.swordsman = { level: 4, exp: 12 };
    save.items = [{ item: "slime_jelly", count: 3 }];
    save.equipment.weapon = { id: "wood_sword", quality: 2, plus: 1 };
    const loaded = migrateSave(JSON.parse(JSON.stringify(save)));
    expect(loaded).toEqual(save);
  });

  it("版0（第2段階の形：レベル・経験値・持ち物だけ）を、剣士の記録として読み替える", () => {
    const old = { level: 3, exp: 7, items: [{ item: "rabbit_fur", count: 2 }] };
    const loaded = migrateSave(old, "冒険者0001")!;
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.name).toBe("冒険者0001");
    expect(loaded.job).toBe("swordsman");
    expect(loaded.jobs.swordsman).toEqual({ level: 3, exp: 7 });
    expect(loaded.jobs.mage).toEqual({ level: 1, exp: 0 });
    expect(loaded.items).toEqual([{ item: "rabbit_fur", count: 2 }]);
    expect(loaded.equipment).toEqual({ weapon: null, armor: null });
    expect(loaded.crafts.smithing).toEqual({ level: 1, exp: 0 });
  });

  it("おかしな値は直し、知らないアイテムは捨てる", () => {
    const loaded = migrateSave({
      version: 1,
      name: "  ",
      job: "dragon",
      jobs: { swordsman: { level: 999, exp: 5 }, mage: "x" },
      items: [
        { item: "slime_jelly", count: 1e9 },
        { item: "unknown", count: 3 },
        { item: "beast_meat", count: 2 },
        { item: "beast_meat", count: 1 },
      ],
      equipment: { weapon: { id: "a", quality: 99, plus: -1 }, armor: { id: 5 } },
    }, "代わりの名前")!;
    expect(loaded.name).toBe("代わりの名前");
    expect(loaded.job).toBe("swordsman");
    expect(loaded.jobs.swordsman).toEqual({ level: MAX_LEVEL, exp: 0 });
    expect(loaded.jobs.mage).toEqual({ level: 1, exp: 0 });
    expect(loaded.items).toEqual([
      { item: "slime_jelly", count: MAX_ITEM_STACK },
      { item: "beast_meat", count: 3 },
    ]);
    expect(loaded.equipment.weapon).toEqual({ id: "a", quality: EQUIP_MAX_QUALITY, plus: 0 });
    expect(loaded.equipment.armor).toBeNull();
  });

  it("読めないもの・今より新しい版は読まない", () => {
    expect(migrateSave(null)).toBeNull();
    expect(migrateSave("text")).toBeNull();
    expect(migrateSave([])).toBeNull();
    expect(migrateSave({ version: SAVE_VERSION + 1 })).toBeNull();
  });
});

describe("名前と合言葉", () => {
  it("名前は前後の空白を除き、1〜12文字だけ使える", () => {
    expect(sanitizeName("  勇者  ")).toBe("勇者");
    expect(sanitizeName("あ".repeat(PLAYER_NAME_MAX))).toBe("あ".repeat(PLAYER_NAME_MAX));
    expect(sanitizeName("あ".repeat(PLAYER_NAME_MAX + 1))).toBeNull();
    expect(sanitizeName("   ")).toBeNull();
    expect(sanitizeName("改\n行")).toBeNull();
    expect(sanitizeName(12)).toBeNull();
  });

  it("はじめの名前は「冒険者」＋4桁の数字", () => {
    expect(defaultName(() => 0)).toBe("冒険者0000");
    expect(defaultName(() => 0.99999)).toBe("冒険者9999");
    expect(sanitizeName(defaultName())).not.toBeNull();
  });

  it("合言葉の形を確かめる", () => {
    expect(isSaveToken("A".repeat(32))).toBe(true);
    expect(isSaveToken("A".repeat(31))).toBe(false);
    expect(isSaveToken("A".repeat(31) + "!")).toBe(false);
    expect(isSaveToken(undefined)).toBe(false);
  });
});
