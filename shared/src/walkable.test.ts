import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  HEIGHTMAP_SIZE,
  MAX_WALK_SLOPE_DEG,
  SIM_DT,
  SPAWN_RADIUS,
  SPAWN_X,
  SPAWN_Z,
  colToWorld,
  createMoveState,
  isWalkable,
  rowToWorld,
  slopeAngleDeg,
  stepMovement,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const data = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const walkable = (x: number, z: number) => isWalkable(data, x, z);

function flat(h: number): Float32Array {
  return new Float32Array(HEIGHTMAP_SIZE * HEIGHTMAP_SIZE).fill(h);
}

describe("入れない場所の判定（地形データ）", () => {
  it("平らな陸には入れる", () => {
    expect(isWalkable(flat(30), 100, 100)).toBe(true);
  });

  it("海（海面より低い所）には入れない", () => {
    expect(isWalkable(flat(-5), 0, 0)).toBe(false);
    expect(isWalkable(data, -999, 0)).toBe(false);
  });

  it("湖の中には入れない（湖底は 24m より低い）", () => {
    const x = colToWorld(170);
    const z = rowToWorld(400);
    expect(isWalkable(data, x, z)).toBe(false);
    // 湖の水面（24m）より高い平らな地面なら、湖の範囲でも水に隠れていないので入れる
    expect(isWalkable(flat(30), x, z)).toBe(true);
  });

  it("急な斜面（崖・渓谷の壁）には入れない", () => {
    // 1m で2m 上がる斜面（約63度）
    const steep = flat(0);
    for (let r = 0; r < HEIGHTMAP_SIZE; r++) {
      for (let c = 0; c < HEIGHTMAP_SIZE; c++) steep[r * HEIGHTMAP_SIZE + c] = 30 + c * 4;
    }
    expect(slopeAngleDeg(steep, 0, 0)).toBeGreaterThan(MAX_WALK_SLOPE_DEG);
    expect(isWalkable(steep, 0, 0)).toBe(false);
    // 実データの南の海岸の崖
    expect(isWalkable(data, -400, -898.5)).toBe(false);
  });

  it("大陸の外には入れない", () => {
    expect(isWalkable(flat(30), 1001, 0)).toBe(false);
    expect(isWalkable(flat(30), 0, -1001)).toBe(false);
    expect(isWalkable(flat(30), Number.NaN, 0)).toBe(false);
  });

  it("出現位置のまわりは、すべて入れる", () => {
    for (let i = 0; i < 360; i += 10) {
      const a = (i * Math.PI) / 180;
      expect(isWalkable(data, SPAWN_X + Math.cos(a) * SPAWN_RADIUS, SPAWN_Z + Math.sin(a) * SPAWN_RADIUS)).toBe(true);
    }
    expect(isWalkable(data, SPAWN_X, SPAWN_Z)).toBe(true);
  });
});

describe("入れない場所での移動", () => {
  const south = { mx: 0, mz: -1, dodge: false };

  it("崖の手前で止まり、中には入らない", () => {
    // 王都の西の浜（王都の南は城の丘の崖なので、丘の外で確かめる）
    const s = createMoveState(-400, -800);
    for (let i = 0; i < 1500; i++) stepMovement(s, south, SIM_DT, walkable);
    expect(isWalkable(data, s.x, s.z)).toBe(true);
    expect(s.z).toBeGreaterThan(-899);
    expect(s.z).toBeLessThan(-890);
  });

  it("回避でも、入れない場所には入らない", () => {
    const s = createMoveState(-400, -889);
    expect(isWalkable(data, s.x, s.z)).toBe(true);
    for (let i = 0; i < 60; i++) stepMovement(s, { ...south, dodge: true }, SIM_DT, walkable);
    expect(isWalkable(data, s.x, s.z)).toBe(true);
  });

  it("壁にそって滑る（斜めに進むと、入れる方向には進める）", () => {
    // x > 0 の側だけ入れる世界
    const wall = (x: number) => x <= 10;
    const s = createMoveState(10, 0);
    for (let i = 0; i < 30; i++) stepMovement(s, { mx: Math.SQRT1_2, mz: Math.SQRT1_2, dodge: false }, SIM_DT, (x) => wall(x));
    expect(s.x).toBeCloseTo(10);
    expect(s.z).toBeGreaterThan(3);
  });

  it("入れない場所に立っていても、抜け出せる", () => {
    const s = createMoveState(0, 0);
    stepMovement(s, { mx: 1, mz: 0, dodge: false }, SIM_DT, (x) => x > 0.5);
    expect(s.x).toBeGreaterThan(0);
  });

  it("walkable を渡さなければ、これまでどおり自由に動ける", () => {
    const s = createMoveState(-990, 0);
    for (let i = 0; i < 30; i++) stepMovement(s, { mx: -1, mz: 0, dodge: false }, SIM_DT);
    expect(s.x).toBeLessThan(-995);
  });
});
