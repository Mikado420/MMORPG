import { describe, expect, it } from "vitest";
import { ENEMY_DEFS, ENEMY_SOUND, EXT_SKILL_DEFS, JOB_IDS, SKILL_TREES, extSkillSound, implSkillSound, skillSoundOfNode } from "./index.js";

describe("スキルの音", () => {
  it("使うスキル（パッシブ以外）はすべて、鳴らす音が決まっている", () => {
    const missing: string[] = [];
    for (const job of JOB_IDS) {
      for (const node of SKILL_TREES[job]) {
        if (node.kind === "passive") continue;
        if (!skillSoundOfNode(node)) missing.push(`${job}:${node.id}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("今ある技（1・2番）と、新しいスキルのすべてに音がある", () => {
    for (const job of JOB_IDS) {
      expect(implSkillSound(job, 1), `${job} 1`).not.toBeNull();
      expect(implSkillSound(job, 2), `${job} 2`).not.toBeNull();
    }
    for (const ext of Object.keys(EXT_SKILL_DEFS) as (keyof typeof EXT_SKILL_DEFS)[]) {
      const sounds = JOB_IDS.map((j) => extSkillSound(j, ext)).filter((s) => s !== null);
      expect(sounds.length, ext).toBeGreaterThan(0);
    }
  });
});

describe("敵の声", () => {
  it("すべての敵の種類に、鳴らす声が決まっている", () => {
    for (const kind of Object.keys(ENEMY_DEFS)) expect(ENEMY_SOUND[kind as keyof typeof ENEMY_SOUND], kind).toBeTruthy();
    expect(Object.keys(ENEMY_SOUND).sort()).toEqual(Object.keys(ENEMY_DEFS).sort());
  });
});
