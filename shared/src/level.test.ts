import { describe, expect, it } from "vitest";
import { MAX_LEVEL, expToNext, gainExp } from "./index.js";

describe("レベルと経験値", () => {
  it("必要な経験値は、レベルが上がるほど増える", () => {
    for (let lv = 1; lv < MAX_LEVEL - 1; lv++) expect(expToNext(lv + 1)).toBeGreaterThan(expToNext(lv));
    expect(expToNext(MAX_LEVEL)).toBe(0);
  });

  it("たまったらレベルが上がり、あまりは次に持ち越す", () => {
    const s = { level: 1, exp: 0 };
    expect(gainExp(s, expToNext(1) - 1)).toBe(0);
    expect(s).toEqual({ level: 1, exp: expToNext(1) - 1 });
    expect(gainExp(s, 3)).toBe(1);
    expect(s).toEqual({ level: 2, exp: 2 });
  });

  it("一度にたくさん入ると、何段も上がる。上限より上には上がらない", () => {
    const s = { level: 1, exp: 0 };
    expect(gainExp(s, expToNext(1) + expToNext(2))).toBe(2);
    expect(s.level).toBe(3);
    gainExp(s, 1e9);
    expect(s).toEqual({ level: MAX_LEVEL, exp: 0 });
  });
});
