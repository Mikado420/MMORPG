import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ALL_DUNGEON_IDS,
  DUNGEON_ENTRANCES,
  DUNGEON_LAYOUTS,
  HEIGHTMAP_SIZE,
  MAP_PLACES,
  PLAINS_CAVE_CAMPS,
  PLAINS_CAVE_CHEST,
  PLAINS_CAVE_MAP,
  PLAINS_CAVE_START,
  POIS,
  RING_ORDER,
  RING_PILLARS,
  RING_TABLET_TEXT,
  SAVE_VERSION,
  TOWER,
  TOWER_CHEST,
  TOWER_HEIGHT,
  TOWER_RAMP_INNER,
  TOWER_RAMP_OUTER,
  TOWER_RAMP_START,
  TOWER_SHARD,
  TOWER_TOP,
  WIND_SHARDS,
  WIND_SHARD_TOTAL,
  groundHeight,
  isWalkable,
  mapWalkable,
  migrateSave,
  newPlayerSave,
  ringTouch,
  towerDeckHeight,
  type PoiDef,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

/** 石柱の番号を順に触れた結果（途中の状態を引き継ぐ） */
function touchAll(pillars: readonly number[], seq: number[] = []) {
  let state = { seq, result: undefined as ReturnType<typeof ringTouch>["result"] | undefined };
  for (const p of pillars) state = ringTouch(state.seq, p);
  return state;
}

describe("古い石の環（石柱の順番）", () => {
  it("石柱は4本で、順番は4本すべてを1回ずつ。石碑の文に、その順に柱の名前が出る", () => {
    expect(RING_PILLARS).toHaveLength(4);
    expect([...RING_ORDER].sort()).toEqual([0, 1, 2, 3]);
    const at = RING_ORDER.map((i) => RING_TABLET_TEXT.indexOf(RING_PILLARS[i]!.name));
    expect(at.every((v) => v >= 0)).toBe(true);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
  });

  it("正しい順に触れると、途中は続きになり、最後で開く", () => {
    const r = [...RING_ORDER];
    expect(ringTouch([], r[0]!)).toEqual({ seq: [r[0]], result: { state: "progress", count: 1 } });
    expect(touchAll(r.slice(0, 3)).result).toEqual({ state: "progress", count: 3 });
    expect(touchAll(r).result).toEqual({ state: "solved" });
  });

  it("順番を間違えたら最初から（途中でも、はじめの1本目でも）", () => {
    const r = [...RING_ORDER];
    const wrongFirst = r.find((i) => i !== r[0])!;
    expect(ringTouch([], wrongFirst)).toEqual({ seq: [], result: { state: "wrong" } });
    const mid = touchAll(r.slice(0, 2));
    expect(ringTouch(mid.seq, r[3]!)).toEqual({ seq: [], result: { state: "wrong" } });
    // 同じ柱にもう一度触れても間違い
    expect(ringTouch(mid.seq, r[1]!).result).toEqual({ state: "wrong" });
  });

  it("間違えたあとのやり直しは、最初の1本目から数え直し（前の分は残らない）", () => {
    const r = [...RING_ORDER];
    const mid = touchAll(r.slice(0, 3));
    const wrong = ringTouch(mid.seq, r[0]!);
    expect(wrong.result.state).toBe("wrong");
    // 間違えた直後に続きの1本（4本目）に触れても開かない
    expect(ringTouch(wrong.seq, r[3]!).result.state).toBe("wrong");
    expect(touchAll(r, wrong.seq).result).toEqual({ state: "solved" });
  });
});

describe("崩れた見張り塔", () => {
  it("外側の坂は、登り口が地面と同じ高さで、登るほど高くなり、頂上は決めた高さになる", () => {
    const base = groundHeight(heights, TOWER.x, TOWER.z);
    const at = (deg: number, r = (TOWER_RAMP_INNER + TOWER_RAMP_OUTER) / 2) => {
      const a = TOWER_RAMP_START + (deg * Math.PI) / 180;
      return towerDeckHeight(heights, TOWER.x + Math.cos(a) * r, TOWER.z + Math.sin(a) * r);
    };
    expect(at(1)!).toBeCloseTo(base, 0);
    expect(at(120)!).toBeGreaterThan(at(60)!);
    expect(at(240)!).toBeGreaterThan(at(120)!);
    expect(towerDeckHeight(heights, TOWER_TOP.x, TOWER_TOP.z)).toBeCloseTo(base + TOWER_HEIGHT, 5);
    // 坂のない側（4分の1周）と、塔から遠い所は、ふつうの地面
    expect(at(315)).toBeNull();
    expect(towerDeckHeight(heights, TOWER.x + 30, TOWER.z)).toBeNull();
  });

  it("坂は登り口から頂上まで歩いてつながっていて、1歩の高さの差が小さい。胴の中には入れない", () => {
    const base = groundHeight(heights, TOWER.x, TOWER.z);
    const mid = (TOWER_RAMP_INNER + TOWER_RAMP_OUTER) / 2;
    let prev = -1;
    for (let deg = 0; deg <= 270; deg += 2) {
      const a = TOWER_RAMP_START + (deg * Math.PI) / 180;
      const x = TOWER.x + Math.cos(a) * mid;
      const z = TOWER.z + Math.sin(a) * mid;
      expect(isWalkable(heights, x, z), `deg ${deg}`).toBe(true);
      const h = towerDeckHeight(heights, x, z)!;
      if (prev >= 0) expect(Math.abs(h - prev)).toBeLessThan(0.7);
      prev = h;
    }
    expect(prev).toBeGreaterThan(base + TOWER_HEIGHT - 1);
    expect(isWalkable(heights, TOWER.x, TOWER.z)).toBe(false);
  });

  it("坂の横腹からは登れず（地面から頂上の足場の下へ入れない）、坂の上を歩いて進むのは通る", () => {
    const mid = (TOWER_RAMP_INNER + TOWER_RAMP_OUTER) / 2;
    const at = (deg: number, r: number) => {
      const a = TOWER_RAMP_START + (deg * Math.PI) / 180;
      return [TOWER.x + Math.cos(a) * r, TOWER.z + Math.sin(a) * r] as const;
    };
    for (let deg = 0; deg < 268; deg += 2) {
      const [fx, fz] = at(deg, mid);
      const [x, z] = at(deg + 2, mid);
      expect(isWalkable(heights, x, z, fx, fz), `deg ${deg}`).toBe(true);
    }
    // 外側の地面から、高い所の足場へ入る
    const [ox, oz] = at(250, TOWER_RAMP_OUTER + 1.5);
    const [ix, iz] = at(250, mid);
    expect(isWalkable(heights, ix, iz, ox, oz)).toBe(false);
    // 頂上の宝箱の真下（地面）からも、宝箱の場所へは入れない
    expect(isWalkable(heights, TOWER_CHEST.x, TOWER_CHEST.z, TOWER_CHEST.x - 3, TOWER_CHEST.z)).toBe(false);
  });

  it("頂上には宝箱と風の欠片が1つあり、歩いて行ける。風の欠片は30個のまま", () => {
    const chest = POIS.find((p) => p.id === "chest_tower_top")!;
    expect([chest.x, chest.z]).toEqual([TOWER_CHEST.x, TOWER_CHEST.z]);
    for (const p of [TOWER_CHEST, TOWER_SHARD]) {
      expect(isWalkable(heights, p.x, p.z)).toBe(true);
      expect(towerDeckHeight(heights, p.x, p.z)).toBeCloseTo(groundHeight(heights, TOWER.x, TOWER.z) + TOWER_HEIGHT, 5);
    }
    expect(WIND_SHARDS.filter((s) => s.x === TOWER_SHARD.x && s.z === TOWER_SHARD.z)).toHaveLength(1);
    expect(WIND_SHARD_TOTAL).toBe(30);
  });
});

describe("草原の小さな洞穴（D5）", () => {
  const layout = DUNGEON_LAYOUTS.d5;
  it("ボスのいないダンジョンで、入口は外の大陸の歩ける場所にあり、中は短い（広間は3つ以下）", () => {
    expect(ALL_DUNGEON_IDS).toContain("d5");
    expect(layout.boss).toBe(false);
    const gate = DUNGEON_ENTRANCES.d5;
    expect(isWalkable(heights, gate.x, gate.z)).toBe(true);
    expect(isWalkable(heights, gate.returnX, gate.returnZ)).toBe(true);
    expect(PLAINS_CAVE_MAP.halls.length).toBeLessThanOrEqual(3);
  });

  it("入る場所・宝箱・出口は中の歩ける所にある。敵は草原の敵の Lv5〜8 で、ボスはいない", () => {
    for (const p of [PLAINS_CAVE_START, PLAINS_CAVE_CHEST, layout.exit, layout.bossExit]) expect(mapWalkable(layout.map, p.x, p.z)).toBe(true);
    expect(PLAINS_CAVE_CAMPS.length).toBeGreaterThan(0);
    for (const c of PLAINS_CAVE_CAMPS) {
      expect(c.level).toBeGreaterThanOrEqual(5);
      expect(c.level).toBeLessThanOrEqual(8);
      expect(mapWalkable(layout.map, c.x, c.z), `${c.kind} ${c.x},${c.z}`).toBe(true);
    }
    expect(layout.chestLoot.length).toBeGreaterThan(0);
  });
});

describe("空白をなくす", () => {
  /** 草原・風車の丘のあたり（王都のまわりから、風車の丘の東の端・石の環の北まで） */
  const AREA = { minX: -400, maxX: 990, minZ: -800, maxZ: 60 };
  const GAP_M = 200;

  const attractions: Array<{ name: string; x: number; z: number }> = [
    ...POIS.filter((p: PoiDef) => p.kind !== "fish").map((p) => ({ name: p.id, x: p.x, z: p.z })),
    ...WIND_SHARDS.map((s) => ({ name: s.id, x: s.x, z: s.z })),
    ...ALL_DUNGEON_IDS.map((d) => ({ name: d, x: DUNGEON_ENTRANCES[d].x, z: DUNGEON_ENTRANCES[d].z })),
  ];

  it("草原・風車の丘のどこに立っても、200m 以内に見どころ・宝箱・採取地・欠片・洞穴のどれかがある", () => {
    const bad: string[] = [];
    let checked = 0;
    for (let x = AREA.minX; x <= AREA.maxX; x += 20) {
      for (let z = AREA.minZ; z <= AREA.maxZ; z += 20) {
        if (!isWalkable(heights, x, z) || groundHeight(heights, x, z) < 2) continue;
        checked++;
        const d = Math.min(...attractions.map((a) => Math.hypot(a.x - x, a.z - z)));
        if (d > GAP_M) bad.push(`${x},${z}`);
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(bad).toEqual([]);
  });

  it("新しい3か所は、地図に出る場所に入っていて、草原の中にある", () => {
    const ids = new Set(MAP_PLACES.map((p) => p.id));
    for (const id of ["dungeon_d5", "sight_tower", "sight_ring"]) expect(ids.has(id), id).toBe(true);
    for (const a of attractions.filter((p) => ["d5", "sight_tower", "sight_ring"].includes(p.name))) {
      expect(a.x).toBeGreaterThanOrEqual(AREA.minX);
      expect(a.x).toBeLessThanOrEqual(AREA.maxX);
      expect(a.z).toBeGreaterThanOrEqual(AREA.minZ);
      expect(a.z).toBeLessThanOrEqual(AREA.maxZ);
    }
  });
});

describe("保存データ（版10：石の環を解いたか）", () => {
  it("新しいキャラは解いていない。古い版（9）からは false で読み替え、解いた記録は保たれる", () => {
    expect(SAVE_VERSION).toBe(10);
    expect(newPlayerSave("a").ringSolved).toBe(false);
    const old = { ...newPlayerSave("a"), version: 9 } as Record<string, unknown>;
    delete old.ringSolved;
    expect(migrateSave(old)?.ringSolved).toBe(false);
    expect(migrateSave({ ...newPlayerSave("a"), ringSolved: true })?.ringSolved).toBe(true);
    expect(migrateSave({ ...newPlayerSave("a"), ringSolved: "yes" })?.ringSolved).toBe(false);
  });
});
