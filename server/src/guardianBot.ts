import { BALANCE_BUILDS, PILLARS, PILLAR_RADIUS, PLAYER_RADIUS, distToSegment, isGuardianWalkable, type JobId } from "@mmorpg/shared";
import type { GuardianSim } from "./guardianSim.js";

// 守護獣の戦いのテスト用の、ふつうの人の動き（職業ごとの間合いとスキル）。テストだけで使う

/** 守護獣との間合いの目安（m。体の端から）：近接は近づき、遠距離は離れて撃つ */
const RANGE: Record<JobId, number> = { swordsman: 1.6, gladiator: 1.6, thief: 1.6, mage: 9, hunter: 9, cleric: 5 };
/** 使う攻撃スキルの枠（使えるとき毎回送る。移るだけのスキルは使わない。振り方は BALANCE_BUILDS） */
const SKILLS: Record<JobId, readonly number[]> = Object.fromEntries(Object.entries(BALANCE_BUILDS).map(([j, b]) => [j, b.press])) as Record<JobId, readonly number[]>;

const toward = (from: { x: number; z: number }, to: { x: number; z: number }) => {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz);
  return len > 0.3 ? { mx: dx / len, mz: dz / len } : { mx: 0, mz: 0 };
};

/** id の人を1 tick 動かす（sim.tick は呼ばない。全員ぶん入力してから呼ぶ） */
export function botInput(sim: GuardianSim, id: string, job: JobId, seq: number): void {
  const snap = sim.snapshot();
  const me = snap.find((p) => p.id === id)!;
  const g = sim.guardian()!;
  if (me.hp <= 0) return;
  if ((me.holdLeft ?? 0) > 0) sim.struggle(id);
  if (me.hp < me.maxHp * 0.7) sim.useItem(id, "potion");
  const status = sim.peekGuardianStatus();
  let goal: { x: number; z: number } | null = null;
  let attack = false;
  let skill: number | undefined;
  const d = Math.hypot(me.x - g.x, me.z - g.z);
  if (status.roar > 0) {
    // 守護獣から見て、いちばん近い柱の真後ろへ（柱が通り道をふさぐときは横を回る）
    const p = PILLARS.reduce((a, b) => (Math.hypot(b.x - me.x, b.z - me.z) < Math.hypot(a.x - me.x, a.z - me.z) ? b : a));
    const pd = Math.hypot(p.x - g.x, p.z - g.z);
    const k = PILLAR_RADIUS + PLAYER_RADIUS + 0.8;
    goal = { x: p.x + ((p.x - g.x) / pd) * k, z: p.z + ((p.z - g.z) / pd) * k };
    if (distToSegment(p.x, p.z, me.x, me.z, goal.x, goal.z) < PILLAR_RADIUS + PLAYER_RADIUS + 0.15) {
      const from = Math.atan2(me.x - p.x, me.z - p.z);
      const to = Math.atan2(p.x - g.x, p.z - g.z);
      const diff = Math.atan2(Math.sin(to - from), Math.cos(to - from));
      const a = from + Math.sign(diff) * Math.min(Math.abs(diff), 1);
      goal = { x: p.x + Math.sin(a) * k, z: p.z + Math.cos(a) * k };
    }
  } else if (g.state === "windup" || g.state === "dash") {
    const dx = me.x - g.x;
    const dz = me.z - g.z;
    const len = Math.max(0.1, d);
    if (sim.fight.move === "charge") {
      // 突進の向きから横へ
      const side = { x: Math.cos(g.facing), z: -Math.sin(g.facing) };
      const s = side.x * dx + side.z * dz >= 0 ? 1 : -1;
      goal = { x: me.x + side.x * s * 4, z: me.z + side.z * s * 4 };
      if (!isGuardianWalkable(goal.x, goal.z)) goal = { x: me.x - side.x * s * 4, z: me.z - side.z * s * 4 };
    } else goal = { x: g.x + (dx / len) * 12, z: g.z + (dz / len) * 12 };
  } else {
    const want = g.radius + RANGE[job];
    if (d > want + 1) goal = { x: g.x, z: g.z };
    else if (d < want - 2 && RANGE[job] > 3) goal = { x: me.x + (me.x - g.x), z: me.z + (me.z - g.z) };
    attack = true;
    const list = SKILLS[job];
    if (list.length > 0) skill = list[seq % list.length];
    if (job === "cleric") {
      const hurt = snap.some((p) => p.hp > 0 && p.hp < p.maxHp * 0.6);
      skill = hurt ? 1 : seq % 2 === 0 ? 2 : undefined;
    }
  }
  sim.receiveInputs(id, [{ seq, ...(goal ? toward(me, goal) : { mx: 0, mz: 0 }), dodge: false, attack, skill }]);
}
