import { describe, expect, it } from "vitest";
import { JOB_IDS, SKILL_TREES, matchSkillIconKind } from "./index.js";

describe("スキルのアイコン", () => {
  it("すべてのスキルにアイコンの種類が決まっている", () => {
    const missing: string[] = [];
    for (const job of JOB_IDS) {
      for (const node of SKILL_TREES[job]) {
        if (!matchSkillIconKind(node)) missing.push(`${job}:${node.id}(${node.name})`);
      }
    }
    expect(missing).toEqual([]);
  });
});
