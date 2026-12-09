import { describe, expect, it } from "vitest";
import { BALANCE_GEAR_TIERS, BALANCE_TEST_ENEMY, GUARDIAN_CAMPS, SIM_DT, WEAPON_LINES, expandCamps, type JobId, type StatSave } from "@mmorpg/shared";
import { buildSave } from "../test/balanceBuild.js";
import { botInput } from "./guardianBot.js";
import { GuardianSim } from "./guardianSim.js";
import { PlayerProgress } from "./playerProgress.js";

// 6職業で、守護神を4人で倒せる強さか（E9）。人数は4人。2組で6職業がすべて入る。乱数は固定

const TICK_MS = SIM_DT * 1000;
const LIMIT_SEC = 10 * 60;
/** 4人で倒せるとき、許す倒れた回数（全員の合計） */
const MAX_DEATHS = 2;

function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

/** 守護神の戦いに来た人：Lv30、その職業の代表的な振り方、深緑の段階の武器、守護神の苔皮鎧。ポーション20個。聖職者は癒し型（癒しの調べ・祝福の歌） */
const CLERIC_HEALER = [["attack", 2], ["skill1", 5], ["blessing_song", 3], ["purify", 3], ["instrument_mastery", 3], ["mercy", 3]] as const;
function member(job: JobId, name: string, stats?: Partial<StatSave>): PlayerProgress {
  const gear = BALANCE_GEAR_TIERS[2]!;
  const save = buildSave(job, BALANCE_TEST_ENEMY.levels[2]!, name, job === "cleric" ? CLERIC_HEALER : undefined, stats);
  save.equipment = { weapon: { id: WEAPON_LINES[job][gear.weaponStage]!, quality: gear.quality, plus: gear.plus }, armor: { id: "moss_hide_armor", quality: 1, plus: 0 } };
  save.items = [{ item: "potion", count: 20 }];
  return new PlayerProgress(save);
}

function fight(jobs: JobId[], seed: number, stats?: Partial<StatSave>): { cleared: boolean; deaths: number; sec: number } {
  const sim = new GuardianSim({ spawns: expandCamps(GUARDIAN_CAMPS), rng: seeded(seed) });
  jobs.forEach((job, i) => sim.addPlayer(`p${i}`, undefined, member(job, `p${i}`, stats)));
  const down = new Set<string>();
  let deaths = 0;
  let seq = 0;
  let ticks = 0;
  for (; ticks < LIMIT_SEC / SIM_DT && !sim.cleared; ticks++) {
    seq++;
    jobs.forEach((job, i) => botInput(sim, `p${i}`, job, seq));
    sim.tick(TICK_MS);
    for (const p of sim.snapshot()) {
      if (p.hp <= 0 && !down.has(p.id)) deaths++;
      if (p.hp <= 0) down.add(p.id);
      else down.delete(p.id);
    }
  }
  return { cleared: sim.cleared, deaths, sec: ticks * SIM_DT };
}

const PARTIES: Array<[string, JobId[]]> = [
  ["剣士・魔道士・盗賊・聖職者", ["swordsman", "mage", "thief", "cleric"]],
  ["剣闘士・狩人・剣士・聖職者", ["gladiator", "hunter", "swordsman", "cleric"]],
];

describe("守護神を4人で倒せる", () => {
  it.each(PARTIES)("%s の4人で、10分以内に倒せる", (_name, jobs) => {
    const r = fight(jobs, 5);
    console.log(_name, JSON.stringify(r));
    expect(r.cleared).toBe(true);
    expect(r.deaths).toBeLessThanOrEqual(MAX_DEATHS);
  });
});

// 極端な振り方（全員が体力だけ・敏捷だけ）でも、10分以内に倒せる
describe("守護神を、極端なステータスの4人で倒せる", () => {
  it.each([["体力だけ", { vit: 1 }], ["敏捷だけ", { agi: 1 }]] as const)("%s", (_n, stats) => {
    const r = fight(PARTIES[0]![1], 5, stats);
    console.log(_n, JSON.stringify(r));
    expect(r.cleared).toBe(true);
  });
});
