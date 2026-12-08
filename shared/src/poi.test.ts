import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BLESS_RESPAWN_SEC,
  FISH_LATENCY_SLACK_SEC,
  FISH_WAIT_MAX_SEC,
  FISH_WAIT_MIN_SEC,
  FISH_WINDOW_SEC,
  GATHER_RESPAWN_SEC,
  HEIGHTMAP_SIZE,
  ITEM_IDS,
  POIS,
  POI_USE_RANGE,
  colToWorld,
  fishCaught,
  isUsablePoi,
  isWalkable,
  nearestPoi,
  poiById,
  poiRespawnSec,
  poiWorkSec,
  rollFish,
  rollFishWait,
  rollYield,
  rowToWorld,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

describe("場所の一覧（POI）", () => {
  it("id は種類とマスの番号で決まり、重ならない。計画の数がそろっている", () => {
    expect(new Set(POIS.map((p) => p.id)).size).toBe(POIS.length);
    const count = (k: string) => POIS.filter((p) => p.kind === k).length;
    expect(count("gather")).toBe(8);
    expect(count("mine")).toBe(2);
    expect(count("fish")).toBe(3);
    // 隠し宝箱12個（H7）・見張り塔と石の環の宝箱2個（H8）を足したぶん
    expect(count("chest")).toBe(19);
    // 見張り塔・石の環・石柱4本・石碑（H8）を足したぶん
    expect(count("sight")).toBe(23);
    // 地形図の場所はマスの番号で決まる。草原の新しい場所（H8）は名前で決まる
    for (const p of POIS) {
      if (/_\d+_\d+$/.test(p.id)) expect(p.id).toBe(`${p.kind}_${p.col}_${p.row}`);
      else expect(p.id.startsWith(`${p.kind}_`)).toBe(true);
    }
  });

  it("地形図の位置から大きくずれていない（ずらしたものも 25m 以内。崖の上の精霊の泉だけ 30m 以内）", () => {
    for (const p of POIS) {
      const limit = p.look === "spring" ? 30 : 25;
      expect(Math.hypot(p.x - colToWorld(p.col), p.z - rowToWorld(p.row)), p.id).toBeLessThanOrEqual(limit);
    }
  });

  it("使う場所には、必ず歩いて行ける（使える距離の中に、歩ける場所がある）", () => {
    for (const p of POIS.filter(isUsablePoi)) {
      let ok = false;
      for (let dx = -2; dx <= 2 && !ok; dx++) for (let dz = -2; dz <= 2 && !ok; dz++) ok = isWalkable(heights, p.x + dx, p.z + dz);
      expect(ok, `${p.id} ${p.name}`).toBe(true);
      expect(nearestPoi(p.x, p.z, POI_USE_RANGE)?.id).toBe(p.id);
    }
  });

  it("採取・採掘は採れるもの、宝箱は中身、見どころは強化・店の種類を持つ。どれも持ち物の種類にある", () => {
    for (const p of POIS) {
      if (p.kind === "gather" || p.kind === "mine") {
        expect(p.yields?.length).toBeGreaterThan(0);
        for (const y of p.yields!) {
          expect(ITEM_IDS).toContain(y.item);
          expect(y.min).toBeGreaterThanOrEqual(1);
          expect(y.max).toBeGreaterThanOrEqual(y.min);
        }
      }
      if (p.kind === "chest") {
        expect(p.loot!.gold + p.loot!.items.length).toBeGreaterThan(0);
        for (const i of p.loot!.items) expect(ITEM_IDS).toContain(i.item);
      }
      if (p.kind === "sight") expect(p.look).toBeTruthy();
    }
    expect(POIS.filter((p) => p.look === "statue")).toHaveLength(1);
    expect(POIS.filter((p) => p.look === "rest")).toHaveLength(1);
    expect(POIS.filter((p) => p.look === "spring")).toHaveLength(1);
  });

  it("poiById と nearestPoi", () => {
    const p = POIS[0]!;
    expect(poiById(p.id)).toBe(p);
    expect(poiById("nothing")).toBeNull();
    expect(poiById(123)).toBeNull();
    expect(nearestPoi(p.x + 1, p.z, 3)?.id).toBe(p.id);
    expect(nearestPoi(p.x + 50, p.z + 50, 3)).toBeNull();
    // 種類をしぼれる
    expect(nearestPoi(p.x, p.z, 1e9, (q) => q.kind === "chest")?.kind).toBe("chest");
  });

  it("復活の時間：宝箱と眺めるだけの見どころは 0、採取・採掘・釣り・女神像は決まった時間", () => {
    const sec = (kind: string) => poiRespawnSec(POIS.find((p) => p.kind === kind && (kind !== "sight" || p.look === "statue"))!);
    expect(sec("chest")).toBe(0);
    expect(sec("gather")).toBe(GATHER_RESPAWN_SEC);
    expect(sec("mine")).toBeGreaterThan(GATHER_RESPAWN_SEC);
    expect(sec("fish")).toBeGreaterThan(0);
    expect(sec("sight")).toBe(BLESS_RESPAWN_SEC);
    expect(poiRespawnSec(POIS.find((p) => p.look === "wreck")!)).toBe(0);
    expect(poiWorkSec(POIS.find((p) => p.kind === "mine")!)).toBeGreaterThan(poiWorkSec(POIS.find((p) => p.kind === "gather")!));
  });

  it("採取の個数は min〜max、釣りは魚の種類と待ち時間の範囲", () => {
    const p = POIS.find((q) => q.id === "gather_290_700")!;
    const seen = new Set<number>();
    for (let i = 0; i < 100; i++) {
      const [y] = rollYield(p, () => i / 100);
      expect(y!.item).toBe("herb");
      seen.add(y!.count);
    }
    expect([...seen].sort()).toEqual([3, 4, 5]);
    expect(rollYield(p, () => 0.999999)[0]!.count).toBe(5);
    expect(rollFish(() => 0)).toBe("fish_big");
    expect(rollFish(() => 0.99)).toBe("fish_small");
    expect(rollFishWait(() => 0)).toBe(FISH_WAIT_MIN_SEC);
    expect(rollFishWait(() => 1)).toBe(FISH_WAIT_MAX_SEC);
  });

  it("釣りの合図：合図の前は失敗、合図から決まった時間のあいだだけ成功", () => {
    expect(fishCaught(-0.01)).toBe(false);
    expect(fishCaught(0)).toBe(true);
    expect(fishCaught(FISH_WINDOW_SEC)).toBe(true);
    expect(fishCaught(FISH_WINDOW_SEC + FISH_LATENCY_SLACK_SEC)).toBe(true);
    expect(fishCaught(FISH_WINDOW_SEC + FISH_LATENCY_SLACK_SEC + 0.01)).toBe(false);
  });
});
