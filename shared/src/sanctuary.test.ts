import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BARRIER,
  HEIGHTMAP_SIZE,
  SANCTUARY_CENTER,
  barrierOpen,
  barrierPushOut,
  barrierText,
  colToWorld,
  inBarrier,
  isWalkable,
  missingBarrierBosses,
  missingBossNames,
  rowToWorld,
  sanctuaryWeight,
  withBarrier,
  type DungeonId,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const data = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const base = (x: number, z: number) => isWalkable(data, x, z);

/** 東（古樹のほう）の入口から歩いて、聖域の中心へ行けるか（マスごとの幅探索） */
function canReachSanctuary(walkable: (x: number, z: number) => boolean): boolean {
  const c0 = 30;
  const c1 = 520;
  const r0 = 0;
  const r1 = 330;
  const w = c1 - c0;
  const seen = new Uint8Array(w * (r1 - r0));
  const idx = (c: number, r: number) => (r - r0) * w + (c - c0);
  const ok = (c: number, r: number) => c >= c0 && c < c1 && r >= r0 && r < r1 && walkable(colToWorld(c), rowToWorld(r));
  const start: [number, number] = [Math.round((BARRIER.x + 1000) / 2 + 20), Math.round((1000 - BARRIER.z) / 2)];
  const goal: [number, number] = [Math.round((SANCTUARY_CENTER.x + 1000) / 2), Math.round((1000 - SANCTUARY_CENTER.z) / 2)];
  expect(ok(start[0], start[1])).toBe(true);
  const queue: Array<[number, number]> = [start];
  seen[idx(start[0], start[1])] = 1;
  for (let i = 0; i < queue.length; i++) {
    const [c, r] = queue[i]!;
    if (Math.abs(c - goal[0]) <= 1 && Math.abs(r - goal[1]) <= 1) return true;
    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        const nc = c + dc;
        const nr = r + dr;
        if (!ok(nc, nr) || seen[idx(nc, nr)]) continue;
        seen[idx(nc, nr)] = 1;
        queue.push([nc, nr]);
      }
    }
  }
  return false;
}

describe("聖域の結界の判定", () => {
  const all: DungeonId[] = ["d1", "d2", "d3"];

  it("3体とも倒した記録があれば通れる。足りなければ通れない", () => {
    expect(barrierOpen(all)).toBe(true);
    expect(barrierOpen([])).toBe(false);
    expect(barrierOpen(["d1", "d2"])).toBe(false);
  });

  it("足りない中ボスの名前が分かる", () => {
    expect(missingBarrierBosses(["d1", "d3"])).toEqual(["d2"]);
    expect(missingBossNames([])).toBe("ゴブリンロード・遺跡の番人・マッシドキング");
    expect(missingBossNames(["d2"])).toBe("ゴブリンロード・マッシドキング");
    expect(missingBossNames(all)).toBe("");
  });

  it("結界の知らせは、通れない人には足りない中ボスの名前を出す", () => {
    expect(barrierText(["d1"])).toContain("まだ通れない");
    expect(barrierText(["d1"])).toContain("遺跡の番人・マッシドキング");
    expect(barrierText(["d1"])).not.toContain("ゴブリンロード");
    expect(barrierText(all)).not.toContain("まだ通れない");
  });

  it("記録がなければ、結界の円の中には入れない（記録があれば入れる）", () => {
    expect(inBarrier(BARRIER.x, BARRIER.z)).toBe(true);
    expect(inBarrier(BARRIER.x + BARRIER.radius + 1, BARRIER.z)).toBe(false);
    const closed = withBarrier(() => true, ["d1"]);
    expect(closed(BARRIER.x, BARRIER.z)).toBe(false);
    expect(closed(BARRIER.x + 40, BARRIER.z)).toBe(true);
    expect(withBarrier(() => true, all)(BARRIER.x, BARRIER.z)).toBe(true);
  });

  it("円の中に入り込んだ通れない人は、東の外へ出される", () => {
    const out = barrierPushOut(BARRIER.x, BARRIER.z, []);
    expect(out).not.toBeNull();
    expect(inBarrier(out!.x, out!.z)).toBe(false);
    expect(out!.x).toBeGreaterThan(BARRIER.x);
    expect(barrierPushOut(BARRIER.x, BARRIER.z, all)).toBeNull();
    expect(barrierPushOut(BARRIER.x + 100, BARRIER.z, [])).toBeNull();
  });

  it("地形：結界のほかに聖域へ行く道はなく、結界が開けば歩いて行ける", () => {
    expect(base(SANCTUARY_CENTER.x, SANCTUARY_CENTER.z)).toBe(true);
    expect(canReachSanctuary(withBarrier(base, []))).toBe(false);
    expect(canReachSanctuary(withBarrier(base, all))).toBe(true);
  });

  it("聖域らしさは、窪地の中で 1、結界の手前（東）で 0", () => {
    expect(sanctuaryWeight(SANCTUARY_CENTER.x, SANCTUARY_CENTER.z, 50)).toBe(1);
    expect(sanctuaryWeight(BARRIER.x + 40, BARRIER.z, 100)).toBe(0);
    const mid = sanctuaryWeight(colToWorld(200), rowToWorld(115), 100);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
});
