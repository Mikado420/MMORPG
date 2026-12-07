import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BRIDGES,
  BRIDGE_LENGTH_M,
  HEIGHTMAP_SIZE,
  RIVERS,
  RIVER_PATHS,
  bridgeDeckHeight,
  groundHeight,
  isDeepWater,
  isWalkable,
  resampleRiver,
  riverSurfaceHeights,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const data = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

function lastPoint(i: number) {
  const p = RIVER_PATHS[i]!;
  return p[p.length - 2]!;
}

describe("川と橋", () => {
  it("川は3本、橋は4か所", () => {
    expect(RIVERS).toHaveLength(3);
    expect(BRIDGES).toHaveLength(4);
  });

  it("湖や海に近い下流は深くて入れない", () => {
    for (let i = 0; i < RIVERS.length; i++) {
      const p = lastPoint(i);
      expect(isDeepWater(p.x, p.z)).toBe(true);
    }
  });

  it("上流の浅い所は歩いて渡れる（深くない）", () => {
    const p = RIVER_PATHS[0]![3]!;
    expect(isDeepWater(p.x, p.z)).toBe(false);
  });

  it("橋は深い所にかかっていない。橋の上に立てる", () => {
    for (const br of BRIDGES) {
      expect(isDeepWater(br.x, br.z)).toBe(false);
      expect(isWalkable(data, br.x, br.z)).toBe(true);
      expect(bridgeDeckHeight(data, br.x, br.z)).not.toBeNull();
    }
  });

  it("橋の板は両端で地面とつながり、橋の外は null", () => {
    for (const br of BRIDGES) {
      const h = BRIDGE_LENGTH_M / 2 - 0.1;
      const end = bridgeDeckHeight(data, br.x + br.ax * h, br.z + br.az * h)!;
      expect(Math.abs(end - groundHeight(data, br.x + br.ax * h, br.z + br.az * h))).toBeLessThan(1.5);
      expect(bridgeDeckHeight(data, br.x + br.ax * (BRIDGE_LENGTH_M + 5), br.z + br.az * (BRIDGE_LENGTH_M + 5))).toBeNull();
    }
  });

  it("川の水面は下流へ向かって、おおむね下がる", () => {
    for (let i = 0; i < RIVERS.length; i++) {
      const pts = resampleRiver(i, 12);
      const ys = riverSurfaceHeights(data, pts);
      expect(ys[0]!).toBeGreaterThanOrEqual(ys[ys.length - 1]!);
      expect(pts.every((p) => p.width > 0)).toBe(true);
    }
  });
});
