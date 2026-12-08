import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BUNTING_LINES,
  CAPITAL_DECOR,
  CAPITAL_X,
  CAPITAL_Z,
  HEIGHTMAP_SIZE,
  STELE_X,
  STELE_Z,
  TOWNSFOLK,
  TOWNSFOLK_HOMES,
  decorInsideObstacle,
  inCapitalObstacle,
  isWalkable,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const data = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

describe("王都の飾り（H6）", () => {
  it("飾りは建物・露店・城壁の中にめり込まない", () => {
    const bad = CAPITAL_DECOR.filter((d) => decorInsideObstacle(d));
    expect(bad).toEqual([]);
  });

  it("旗飾りの柱は建物の中に立たない", () => {
    for (const l of BUNTING_LINES) {
      expect(inCapitalObstacle(CAPITAL_X + l.ax, CAPITAL_Z + l.az)).toBe(false);
      expect(inCapitalObstacle(CAPITAL_X + l.bx, CAPITAL_Z + l.bz)).toBe(false);
    }
  });

  it("飾りは転移の石碑のすぐそばに置かない", () => {
    for (const d of CAPITAL_DECOR) expect(Math.hypot(CAPITAL_X + d.dx - STELE_X, CAPITAL_Z + d.dz - STELE_Z)).toBeGreaterThan(3);
  });

  it("画質を下げると段ごとに数が減る（低は中より少ない）", () => {
    const n = (t: number) => CAPITAL_DECOR.filter((d) => d.tier <= t).length;
    expect(n(0)).toBeGreaterThan(8);
    expect(n(0)).toBeLessThan(n(1));
    expect(n(1)).toBeLessThan(n(2));
  });

  it("町の人の出発点は、歩ける所で建物の外", () => {
    expect(TOWNSFOLK_HOMES.length).toBeGreaterThanOrEqual(TOWNSFOLK.count.high);
    for (const [dx, dz] of TOWNSFOLK_HOMES) {
      expect(inCapitalObstacle(CAPITAL_X + dx, CAPITAL_Z + dz)).toBe(false);
      expect(isWalkable(data, CAPITAL_X + dx, CAPITAL_Z + dz)).toBe(true);
    }
    expect(TOWNSFOLK.count.low).toBeLessThan(TOWNSFOLK.count.mid);
    expect(TOWNSFOLK.count.mid).toBeLessThan(TOWNSFOLK.count.high);
  });
});
