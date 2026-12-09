import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EQUIP_DEFS,
  HEIGHTMAP_SIZE,
  HIDDEN_CHESTS,
  POIS,
  SHARD_REWARDS,
  WIND_SHARDS,
  WIND_SHARD_TOTAL,
  groundHeight,
  inCapitalObstacle,
  isWalkable,
  migrateSave,
  newPlayerSave,
  nextClaimable,
  shardsNear,
  SAVE_VERSION,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

/** 立てて、水の中や建物の中でない（まわり1.5m も歩ける） */
function standable(x: number, z: number): boolean {
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (!isWalkable(heights, x + dx * 1.5, z + dz * 1.5)) return false;
  return groundHeight(heights, x, z) > 1;
}

describe("風の欠片", () => {
  it("30個あり、id と位置が重ならない", () => {
    expect(WIND_SHARD_TOTAL).toBe(30);
    expect(new Set(WIND_SHARDS.map((s) => s.id)).size).toBe(30);
    for (const a of WIND_SHARDS) for (const c of WIND_SHARDS) if (a !== c) expect(Math.hypot(a.x - c.x, a.z - c.z), `${a.id} ${c.id}`).toBeGreaterThan(10);
  });

  it("どの欠片も歩ける場所にあり、王都の建物・城壁の中にはない", () => {
    for (const s of WIND_SHARDS) {
      expect(standable(s.x, s.z), s.id).toBe(true);
      expect(inCapitalObstacle(s.x, s.z), s.id).toBe(false);
    }
  });

  it("半分は草原・風車の丘・王都のまわり（z が -900〜200、東西 -400〜900 の内側）にある", () => {
    const plains = WIND_SHARDS.filter((s) => s.z < 200 && s.z > -900 && s.x > -400 && s.x < 900);
    expect(plains.length).toBeGreaterThanOrEqual(15);
  });

  it("拾った欠片は近くの一覧に出ない", () => {
    const s = WIND_SHARDS[0]!;
    expect(shardsNear(s.x, s.z, 15, new Set()).map((x) => x.id)).toContain(s.id);
    expect(shardsNear(s.x, s.z, 15, new Set([s.id])).map((x) => x.id)).not.toContain(s.id);
  });

  it("ごほうびは10・20・30個で、足りている順に1回ずつ。翠風の外套は古樹皮の鎧と苔皮鎧の間の強さ", () => {
    expect(SHARD_REWARDS.map((r) => r.count)).toEqual([10, 20, 30]);
    expect(nextClaimable(9, [])).toBeNull();
    expect(nextClaimable(10, [])?.count).toBe(10);
    expect(nextClaimable(10, [10])).toBeNull();
    expect(nextClaimable(30, [10])?.count).toBe(20);
    expect(nextClaimable(30, [10, 20, 30])).toBeNull();
    const d = EQUIP_DEFS.verdant_cloak.defense;
    expect(d).toBeGreaterThan(EQUIP_DEFS.bark_armor.defense);
    expect(d).toBeLessThan(EQUIP_DEFS.moss_hide_armor.defense);
  });
});

describe("隠し宝箱", () => {
  const chests = POIS.filter((p) => HIDDEN_CHESTS.some((h) => `chest_${h.col}_${h.row}` === p.id));

  it("12個あり、歩ける場所にあって、王都の建物の中にはなく、ほかの場所と離れている", () => {
    expect(HIDDEN_CHESTS).toHaveLength(12);
    expect(chests).toHaveLength(12);
    for (const c of chests) {
      expect(standable(c.x, c.z), c.id).toBe(true);
      expect(inCapitalObstacle(c.x, c.z), c.id).toBe(false);
      expect(c.loot!.gold, c.id).toBeGreaterThan(0);
      for (const o of POIS) if (o !== c) expect(Math.hypot(o.x - c.x, o.z - c.z), `${c.id} ${o.id}`).toBeGreaterThan(8);
    }
  });
});

describe("保存データの版9（風の欠片の記録）", () => {
  it("古い版（版8・版7）には欠片の記録がなく、空から始まる", () => {
    for (const version of [7, 8]) {
      const old = { ...newPlayerSave("たろう"), version } as Record<string, unknown>;
      delete old.shards;
      delete old.shardRewards;
      const loaded = migrateSave(old)!;
      expect(loaded.version).toBe(SAVE_VERSION);
      expect(loaded.shards).toEqual([]);
      expect(loaded.shardRewards).toEqual([]);
    }
  });

  it("版9 の記録は残り、おかしな id・ごほうびは捨てる。開けた宝箱は見つけた場所にも入る", () => {
    const a = WIND_SHARDS[3]!.id;
    const c = POIS.find((p) => p.kind === "chest")!.id;
    const loaded = migrateSave({ version: SAVE_VERSION, shards: [a, a, "x", 5], shardRewards: [10, 10, 15, "a"], chests: [c], found: [] })!;
    expect(loaded.shards).toEqual([a]);
    expect(loaded.shardRewards).toEqual([10]);
    expect(loaded.found).toContain(c);
  });
});
