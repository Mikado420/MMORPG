import { describe, expect, it } from "vitest";
import { ENEMY_DEFS, SANCTUARY_CAMPS, SIM_DT, enemyStats, expandCamps } from "@mmorpg/shared";
import { Enemies } from "./enemies.js";

// 守護獣の聖域（D3）：苔の番人は、苔で少しずつ回復する。結界の判定は worldSim.test.ts

const camp = { kind: "moss_guardian", level: 33, x: 0, z: 0, count: 1, spread: 0 } as const;

describe("苔の番人", () => {
  it("聖域の群れは、すべて苔の番人（Lv32〜35）", () => {
    expect(SANCTUARY_CAMPS.length).toBeGreaterThan(0);
    for (const c of SANCTUARY_CAMPS) {
      expect(c.kind).toBe("moss_guardian");
      expect(c.level).toBeGreaterThanOrEqual(32);
      expect(c.level).toBeLessThanOrEqual(35);
    }
  });

  it("戦っていなくても、苔で少しずつ回復し、最大 HP を超えない", () => {
    const enemies = new Enemies(expandCamps([camp]), () => 0.5, true);
    const e = [...enemies.alive()][0]!;
    const max = enemyStats("moss_guardian", 33).maxHp;
    enemies.damage(e, Math.floor(max / 2), "p");
    // 攻撃した相手が見えなくなって戻る途中の「全回復」と区別するため、戻る前の状態にそろえる
    e.state = "idle";
    e.timer = 1e9;
    const hurt = e.hp;
    expect(hurt).toBeLessThan(max);
    // 1秒ぶんの計算を進める（誰もいないので動かない）
    for (let i = 0; i < Math.round(1 / SIM_DT); i++) enemies.tick(SIM_DT, [], () => true, () => {});
    const gained = e.hp - hurt;
    const expected = max * ENEMY_DEFS.moss_guardian.regen!.ratioPerSec;
    expect(gained).toBeGreaterThan(expected * 0.8);
    expect(gained).toBeLessThan(expected * 1.2 + 1);
    for (let i = 0; i < Math.round(200 / SIM_DT); i++) enemies.tick(SIM_DT, [], () => true, () => {});
    expect(e.hp).toBe(max);
  });
});
