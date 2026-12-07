import { describe, expect, it } from "vitest";
import { SAVE_VERSION, migrateSave, newPlayerSave } from "./index.js";

describe("中ボスを倒した記録（版6）", () => {
  it("はじめての人は、まだ誰も倒していない", () => {
    expect(newPlayerSave("a").bosses).toEqual([]);
  });

  it("版6 の記録は、知っているダンジョンだけを決まった並び順で読む", () => {
    const loaded = migrateSave({ version: 6, bosses: ["d3", "d1", "d9", 3, "d1"] })!;
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.bosses).toEqual(["d1", "d3"]);
    expect(migrateSave({ version: 6, bosses: "d1" })!.bosses).toEqual([]);
    // 版6 では、レシピ書から見分けない（記録のとおり）
    expect(migrateSave({ version: 6, recipes: ["horn_sword"], bosses: [] })!.bosses).toEqual([]);
  });

  it("版5 以前の記録は、宝箱のレシピ書を覚えているダンジョンの中ボスを倒したことにする", () => {
    expect(migrateSave({ version: 5, recipes: ["bone_armor", "stone_armor"] })!.bosses).toEqual(["d1", "d2"]);
    expect(migrateSave({ version: 5, recipes: ["guardian_staff"] })!.bosses).toEqual(["d2"]);
    expect(migrateSave({ version: 5 })!.bosses).toEqual([]);
    expect(migrateSave({ version: 3, recipes: ["horn_sword"] })!.bosses).toEqual(["d1"]);
  });

  it("読み直しても変わらない", () => {
    const save = migrateSave({ version: 6, bosses: ["d2"] })!;
    expect(migrateSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });
});
