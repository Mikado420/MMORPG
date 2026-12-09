import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ENEMY_DEFS,
  FOREST_VILLAGE_X,
  FOREST_VILLAGE_Z,
  GORGE_CAMPS,
  HEIGHTMAP_SIZE,
  PLAYER_DASH_SPEED,
  PLAYER_WALK_SPEED,
  SIM_DT,
  SLOW_SPEED_MULT,
  SPAWN_X,
  SPAWN_Z,
  SUSPENSION_ENDS,
  SUSPENSION_LIFT_M,
  SUSPENSION_SAG_M,
  colToWorld,
  expandCamps,
  gorgeWeight,
  groundHeight,
  isWalkable,
  onSuspensionBridge,
  rowToWorld,
  createMoveState,
  stepMovement,
  suspensionDeckHeight,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const w = (x: number, z: number) => gorgeWeight(x, z, groundHeight(heights, x, z));

describe("霧の渓谷の区間", () => {
  it("王都・草原・森の村は 0、渓谷の高台は 1。森から坂を登るとなめらかに濃くなる", () => {
    expect(w(SPAWN_X, SPAWN_Z)).toBe(0);
    expect(w(-30, -570)).toBe(0);
    expect(w(FOREST_VILLAGE_X, FOREST_VILLAGE_Z)).toBe(0);
    expect(w(colToWorld(918), rowToWorld(206))).toBeGreaterThan(0.9);
    expect(w(colToWorld(800), rowToWorld(150))).toBeGreaterThan(0.9);
    let prev = w(colToWorld(770), rowToWorld(335));
    for (let c = 770; c <= 930; c += 2) {
      const v = w(colToWorld(c), rowToWorld(335));
      expect(Math.abs(v - prev), `col=${c}`).toBeLessThan(0.06);
      prev = v;
    }
  });
});

describe("吊り橋", () => {
  const { from, to, length } = SUSPENSION_ENDS;
  const at = (t: number) => [from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t] as const;

  it("両端は谷の縁の入れる所で、橋の上はずっと入れる（谷の上でも）", () => {
    expect(isWalkable(heights, from.x, from.z)).toBe(true);
    expect(isWalkable(heights, to.x, to.z)).toBe(true);
    for (let t = 0; t <= 1; t += 0.01) {
      const [x, z] = at(t);
      expect(onSuspensionBridge(x, z)).toBe(true);
      expect(isWalkable(heights, x, z), `t=${t}`).toBe(true);
    }
    // 橋の幅の外は橋の上ではない
    const [mx, mz] = at(0.5);
    const ux = (to.x - from.x) / length;
    const uz = (to.z - from.z) / length;
    expect(onSuspensionBridge(mx - uz * 6, mz + ux * 6)).toBe(false);
  });

  it("板の高さは、両端は地面のすぐ上、真ん中は SUSPENSION_SAG_M ぶんたるむ。途切れない", () => {
    const [x0, z0] = at(0);
    const [x1, z1] = at(1);
    expect(suspensionDeckHeight(heights, x0, z0)).toBeCloseTo(groundHeight(heights, x0, z0) + SUSPENSION_LIFT_M, 4);
    expect(suspensionDeckHeight(heights, x1, z1)).toBeCloseTo(groundHeight(heights, x1, z1) + SUSPENSION_LIFT_M, 4);
    const [xm, zm] = at(0.5);
    const mid = (suspensionDeckHeight(heights, x0, z0)! + suspensionDeckHeight(heights, x1, z1)!) / 2 - SUSPENSION_SAG_M;
    expect(suspensionDeckHeight(heights, xm, zm)).toBeCloseTo(mid, 4);
    let prev = suspensionDeckHeight(heights, x0, z0)!;
    for (let t = 0.01; t <= 1; t += 0.01) {
      const [x, z] = at(t);
      const h = suspensionDeckHeight(heights, x, z)!;
      expect(Math.abs(h - prev)).toBeLessThan(1.2);
      prev = h;
    }
    expect(suspensionDeckHeight(heights, FOREST_VILLAGE_X, FOREST_VILLAGE_Z)).toBeNull();
  });
});

describe("霧の渓谷の敵の置き場所", () => {
  const spawns = expandCamps(GORGE_CAMPS);

  it("5種類すべていて、ミストドラゴンは1体。どれも渓谷の中の入れる場所で、うろつく範囲も入れる", () => {
    for (const kind of ["mist_eagle", "rock_lizard", "harpy", "crystal_slime"] as const) {
      expect(spawns.filter((s) => s.kind === kind).length, kind).toBeGreaterThanOrEqual(3);
    }
    expect(spawns.filter((s) => s.kind === "mist_lord")).toHaveLength(1);
    for (const s of spawns) {
      expect(isWalkable(heights, s.x, s.z), s.id).toBe(true);
      expect(w(s.x, s.z), s.id).toBeGreaterThan(0.1);
      const r = ENEMY_DEFS[s.kind].wanderRadius;
      let ok = 0;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        if (isWalkable(heights, s.x + Math.sin(a) * r, s.z + Math.cos(a) * r)) ok++;
      }
      expect(ok, s.id).toBeGreaterThanOrEqual(6);
    }
  });

  it("森の村から歩いて、ミストドラゴンのいる高台まで行ける（吊り橋を使っても使わなくても）", () => {
    const step = 6;
    const reach = (useBridge: boolean): Set<string> => {
      const ok = (x: number, z: number) => (useBridge ? isWalkable(heights, x, z) : isWalkable(heights, x, z) && !onSuspensionBridge(x, z));
      const key = (i: number, j: number) => `${i},${j}`;
      const seen = new Set<string>();
      const q: Array<[number, number]> = [[Math.round(FOREST_VILLAGE_X / step), Math.round(FOREST_VILLAGE_Z / step)]];
      seen.add(key(...q[0]!));
      while (q.length) {
        const [i, j] = q.pop()!;
        for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const k = key(i + a, j + c);
          if (seen.has(k) || !ok((i + a) * step, (j + c) * step)) continue;
          seen.add(k);
          q.push([i + a, j + c]);
        }
      }
      return seen;
    };
    const boss = spawns.find((s) => s.kind === "mist_lord")!;
    const bi = `${Math.round(boss.x / step)},${Math.round(boss.z / step)}`;
    expect(reach(false).has(bi)).toBe(true);
    expect(reach(true).has(bi)).toBe(true);
  });

  it("吊り橋の東の端のすぐ先にミストドラゴンがいる。吊り橋で渡った所に、ミストドラゴンの高台がある", () => {
    const boss = spawns.find((s) => s.kind === "mist_lord")!;
    expect(Math.hypot(boss.x - SUSPENSION_ENDS.to.x, boss.z - SUSPENSION_ENDS.to.z)).toBeLessThan(ENEMY_DEFS.mist_lord.aggroRange * 2);
    expect(ENEMY_DEFS.mist_lord.boss).toBe(true);
    expect(ENEMY_DEFS.mist_lord.mist?.radius).toBeGreaterThan(0);
  });
});

describe("動きが遅くなる状態（ミストフェアリーの声）", () => {
  const walk = (slowSec: number, sec: number): number => {
    const m = createMoveState(0, 0);
    m.slowLeft = slowSec;
    for (let i = 0; i < sec / SIM_DT; i++) stepMovement(m, { mx: 0, mz: 1, dodge: false }, SIM_DT);
    return m.z;
  };

  it("遅いあいだは歩く速さが半分になり、時間がたつと元に戻る", () => {
    expect(walk(100, 2)).toBeLessThan(walk(0, 2) * 0.62);
    const m = createMoveState(0, 0);
    m.slowLeft = 1;
    for (let i = 0; i < 3 / SIM_DT; i++) stepMovement(m, { mx: 0, mz: 1, dodge: false }, SIM_DT);
    expect(m.slowLeft).toBe(0);
    expect(m.speed).toBeGreaterThan(PLAYER_WALK_SPEED * SLOW_SPEED_MULT + 1);
  });

  it("ダッシュも遅くなる。回避は遅くならない", () => {
    const m = createMoveState(0, 0);
    m.slowLeft = 100;
    for (let i = 0; i < 3 / SIM_DT; i++) stepMovement(m, { mx: 0, mz: 1, dodge: false }, SIM_DT);
    expect(m.speed).toBeLessThanOrEqual(PLAYER_DASH_SPEED * SLOW_SPEED_MULT);
    const d = createMoveState(0, 0);
    d.slowLeft = 100;
    stepMovement(d, { mx: 0, mz: 1, dodge: true }, SIM_DT);
    const e = createMoveState(0, 0);
    stepMovement(e, { mx: 0, mz: 1, dodge: true }, SIM_DT);
    expect(d.z).toBeCloseTo(e.z, 6);
  });
});
