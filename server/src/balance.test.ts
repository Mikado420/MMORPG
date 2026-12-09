import { describe, expect, it } from "vitest";
import {
  BALANCE_EXTREME_MAX_RATIO,
  BALANCE_GEAR_TIERS,
  BALANCE_MAX_RATIO,
  BALANCE_PLUS_LEVELS,
  type JobId,
  type StatSave,
} from "@mmorpg/shared";
import { JOBS, LIMIT_SEC, timeToKill } from "../test/killTime.js";

// 6職業の強さの測定（E9）。同じレベルの敵を、ふつうに戦い続けて倒すまでの時間を比べる。決まった動きだけで、乱数は使わない
describe("6職業の強さ", () => {
  const cases = BALANCE_GEAR_TIERS.flatMap((_, tier) => BALANCE_PLUS_LEVELS.map((plus) => [tier, plus] as const));
  it.each(cases)("同じレベルの敵を倒すまでの時間（段階 %i・+%i）", (tier, plus) => {
    const times = Object.fromEntries(JOBS.map((j) => [j, timeToKill(j, tier, plus)])) as Record<JobId, number>;
    console.log(tier, plus, JSON.stringify(times));
    expect(Object.values(times).every((t) => t < LIMIT_SEC)).toBe(true);
    const damage = JOBS.filter((j) => j !== "cleric").map((j) => times[j]);
    expect(Math.max(...damage) / Math.min(...damage)).toBeLessThanOrEqual(BALANCE_MAX_RATIO);
  });
});

// 極端な振り方（ポイントを全部1つに振る）でも、おすすめ振りの5倍以内の時間で倒せる（第1大陸で詰まらない）。聖職者は最初の段階だけ
const EXTREME: Array<keyof StatSave> = ["str", "dex", "agi", "int", "vit"];
describe("極端なステータスの振り方", () => {
  it.each([[0, 0], [0, 5], [3, 0], [3, 5]])("1つだけに振っても倒せる（段階 %i・+%i）", (tier, plus) => {
    // 聖職者は攻撃が主役ではない。守りの高い敵（段階1以上）に力などだけを振ると最低ダメージになり、ソロでは倒せないので、最初の段階だけ確かめる
    for (const job of JOBS.filter((j) => j !== "cleric" || tier === 0)) {
      const base = timeToKill(job, tier, plus);
      for (const id of EXTREME) {
        const t = timeToKill(job, tier, plus, { [id]: 1 });
        expect(t, `${job} ${id}`).toBeLessThanOrEqual(base * BALANCE_EXTREME_MAX_RATIO);
      }
    }
  });
});
