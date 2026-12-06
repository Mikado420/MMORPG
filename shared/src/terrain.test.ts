import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  HEIGHTMAP_SIZE,
  LAKE_LEVEL,
  colToWorld,
  groundHeight,
  isLakeCell,
  rowToWorld,
  standHeight,
  waterLevel,
  worldToCol,
  worldToRow,
} from "./terrain.js";

function flat(h: number): Float32Array {
  return new Float32Array(HEIGHTMAP_SIZE * HEIGHTMAP_SIZE).fill(h);
}

describe("座標の変換", () => {
  it("マスの位置とワールド座標を行き来できる", () => {
    expect(worldToCol(colToWorld(123))).toBeCloseTo(123);
    expect(worldToRow(rowToWorld(456))).toBeCloseTo(456);
  });

  it("北が1行目、西が1列目になる", () => {
    expect(rowToWorld(0)).toBeGreaterThan(rowToWorld(999));
    expect(colToWorld(0)).toBeLessThan(colToWorld(999));
  });
});

describe("地面の高さ", () => {
  it("マスの間は補って求める", () => {
    const d = flat(0);
    d[500 * HEIGHTMAP_SIZE + 500] = 10;
    d[500 * HEIGHTMAP_SIZE + 501] = 20;
    d[501 * HEIGHTMAP_SIZE + 500] = 10;
    d[501 * HEIGHTMAP_SIZE + 501] = 20;
    expect(groundHeight(d, colToWorld(500), rowToWorld(500))).toBeCloseTo(10);
    expect(groundHeight(d, colToWorld(500.5), rowToWorld(500.5))).toBeCloseTo(15);
  });

  it("範囲の外でも端の高さを返す", () => {
    expect(groundHeight(flat(7), 5000, -5000)).toBeCloseTo(7);
  });

  it("実際の高さデータで、原点（中央）は陸になる", () => {
    const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
    const d = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
    expect(groundHeight(d, 0, 0)).toBeGreaterThan(10);
    expect(groundHeight(d, -1000, 0)).toBeLessThan(0);
  });
});

describe("水面", () => {
  it("湖の中は 24m、外は海の 0m", () => {
    expect(isLakeCell(170, 400)).toBe(true);
    expect(isLakeCell(500, 500)).toBe(false);
    expect(waterLevel(colToWorld(170), rowToWorld(400))).toBe(LAKE_LEVEL);
    expect(waterLevel(0, 0)).toBe(0);
  });

  it("水の中では水面近くに浮かぶ", () => {
    expect(standHeight(flat(-20), 0, 0)).toBeCloseTo(-1);
    expect(standHeight(flat(30), 0, 0)).toBeCloseTo(30);
  });
});
