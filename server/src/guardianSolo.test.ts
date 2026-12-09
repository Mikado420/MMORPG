import { describe, expect, it } from "vitest";
import {
  GUARDIAN_CAMPS,
  PILLARS,
  PILLAR_RADIUS,
  PLAYER_RADIUS,
  SIM_DT,
  distToSegment,
  expandCamps,
  isGuardianWalkable,
  newPlayerSave,
} from "@mmorpg/shared";
import { GuardianSim } from "./guardianSim.js";
import { PlayerProgress } from "./playerProgress.js";

const TICK_MS = SIM_DT * 1000;

function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

/** 守護神の聖域まで来た剣士（根の迷宮の剣と古樹皮の鎧、ポーション20個） */
function soloSwordsman(): PlayerProgress {
  const save = newPlayerSave("ソロ");
  save.equipment = { weapon: { id: "spore_sword", quality: 1, plus: 0 }, armor: { id: "bark_armor", quality: 1, plus: 0 } };
  save.items = [{ item: "potion", count: 20 }];
  return new PlayerProgress(save);
}

/**
 * ソロの人の動き（ふつうの人がする程度）：守護神に近づいて攻撃し続ける。構えを見たら離れる（突進は横へ避ける）。
 * 角が光ったら、いちばん近い柱の陰へ走る。縛られたら連打で振りほどく。HP が減ったらポーションを飲む
 */
function botStep(sim: GuardianSim, seq: number): void {
  const me = sim.snapshot().find((p) => p.id === "a")!;
  const g = sim.guardian()!;
  const status = sim.peekGuardianStatus();
  let goal: { x: number; z: number } | null = null;
  let attack = false;
  if ((me.holdLeft ?? 0) > 0) sim.struggle("a");
  if (me.hp < 70) sim.useItem("a", "potion");
  if (status.roar > 0) {
    // 守護神から見て、いちばん近い柱の真後ろへ
    const p = PILLARS.reduce((a, b) => (Math.hypot(b.x - me.x, b.z - me.z) < Math.hypot(a.x - me.x, a.z - me.z) ? b : a));
    const d = Math.hypot(p.x - g.x, p.z - g.z);
    const k = PILLAR_RADIUS + PLAYER_RADIUS + 0.8;
    goal = { x: p.x + ((p.x - g.x) / d) * k, z: p.z + ((p.z - g.z) / d) * k };
    // 柱が通り道をふさいでいたら、柱の横を回る
    if (distToSegment(p.x, p.z, me.x, me.z, goal.x, goal.z) < PILLAR_RADIUS + PLAYER_RADIUS + 0.15) {
      const from = Math.atan2(me.x - p.x, me.z - p.z);
      const diff = Math.atan2(Math.sin(Math.atan2(p.x - g.x, p.z - g.z) - from), Math.cos(Math.atan2(p.x - g.x, p.z - g.z) - from));
      const a = from + Math.sign(diff) * Math.min(Math.abs(diff), 1);
      goal = { x: p.x + Math.sin(a) * k, z: p.z + Math.cos(a) * k };
    }
  } else if (g.state === "windup" || g.state === "dash") {
    const dx = me.x - g.x;
    const dz = me.z - g.z;
    const d = Math.max(0.1, Math.hypot(dx, dz));
    if (sim.fight.move === "charge") {
      // 突進の向きから横へ
      const side = { x: Math.cos(g.facing), z: -Math.sin(g.facing) };
      const s = side.x * dx + side.z * dz >= 0 ? 1 : -1;
      goal = { x: me.x + side.x * s * 4, z: me.z + side.z * s * 4 };
      if (!isGuardianWalkable(goal.x, goal.z)) goal = { x: me.x - side.x * s * 4, z: me.z - side.z * s * 4 };
    } else goal = { x: g.x + (dx / d) * 12, z: g.z + (dz / d) * 12 };
  } else {
    const d = Math.hypot(me.x - g.x, me.z - g.z);
    if (d > g.radius + 1.6) goal = { x: g.x, z: g.z };
    attack = true;
  }
  let mx = 0;
  let mz = 0;
  if (goal) {
    const dx = goal.x - me.x;
    const dz = goal.z - me.z;
    const len = Math.hypot(dx, dz);
    if (len > 0.3) {
      mx = dx / len;
      mz = dz / len;
    }
  }
  sim.receiveInputs("a", [{ seq, mx, mz, dodge: false, attack }]);
  sim.tick(TICK_MS);
}

describe("ソロで倒せる", () => {
  it.each([3, 11, 29])("聖域まで来た剣士1人で、10分以内に守護神を倒せる（乱数 %i）", (seed) => {
    const sim = new GuardianSim({ spawns: expandCamps(GUARDIAN_CAMPS), rng: seeded(seed) });
    sim.addPlayer("a", undefined, soloSwordsman());
    let deaths = 0;
    let wasDead = false;
    let seq = 0;
    for (let i = 0; i < (10 * 60) / SIM_DT && !sim.cleared; i++) {
      botStep(sim, ++seq);
      const dead = sim.snapshot()[0]!.hp <= 0;
      if (dead && !wasDead) deaths++;
      wasDead = dead;
    }
    expect(sim.cleared).toBe(true);
    expect(deaths).toBe(0);
  });
});
