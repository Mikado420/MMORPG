import { describe, expect, it } from "vitest";
import { SAVE_VERSION, migrateSave, newPlayerSave } from "./index.js";

describe("中ボスを倒した記録（版6）", () => {
  it("はじめての人は、まだ誰も倒していない", () => {
    expect(newPlayerSave("a").bosses).toEqual([]);
  });

  it("版6 の記録は、知っているダンジョンだけを決まった並び順で読む", () => {
    const loaded = migrateSave({ version: SAVE_VERSION, bosses: ["d3", "d1", "d9", 3, "d1"] })!;
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.bosses).toEqual(["d1", "d3"]);
    expect(migrateSave({ version: SAVE_VERSION, bosses: "d1" })!.bosses).toEqual([]);
    // 版6 では、レシピ書から見分けない（記録のとおり）
    expect(migrateSave({ version: SAVE_VERSION, recipes: ["horn_sword"], bosses: [] })!.bosses).toEqual([]);
  });

  it("読み直しても変わらない", () => {
    const save = migrateSave({ version: SAVE_VERSION, bosses: ["d2"] })!;
    expect(migrateSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });
});
