import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BUILDINGS,
  CAPITAL_X,
  CAPITAL_Z,
  CASTLE,
  CASTLE_FRONT,
  HARBOR_ROAD,
  HARBOR_X,
  HARBOR_Z,
  HEIGHTMAP_SIZE,
  HOUSES,
  NPCS,
  PLAZA_X,
  PLAZA_Z,
  SIM_DT,
  SPAWN_X,
  SPAWN_Z,
  STELE_X,
  STELE_Z,
  TRIUMPH_ARCH,
  createMoveState,
  groundHeight,
  inCapitalObstacle,
  isWalkable,
  npcSpot,
  stepMovement,
  wallRatio,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const data = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const walkable = (x: number, z: number) => isWalkable(data, x, z);
/** 王都の中心からの差を、世界の位置に直す */
const at = (dx: number, dz: number): [number, number] => [CAPITAL_X + dx, CAPITAL_Z + dz];

/** 目印の点を順にたどって歩く。たどり着けた最後の点の番号を返す */
function walkRoute(route: ReadonlyArray<readonly [number, number]>, maxSec = 240): { reached: number; x: number; z: number } {
  const s = createMoveState(route[0]![0], route[0]![1]);
  let k = 1;
  for (let i = 0; i < maxSec / SIM_DT && k < route.length; i++) {
    const [tx, tz] = route[k]!;
    const dx = tx - s.x;
    const dz = tz - s.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.2) {
      k++;
      continue;
    }
    stepMovement(s, { mx: dx / d, mz: dz / d, dodge: false }, SIM_DT, walkable);
  }
  return { reached: k - 1, x: s.x, z: s.z };
}

describe("王都の街並み（H5）", () => {
  it("家は今の約3倍あり、城壁の中で重ならない", () => {
    expect(HOUSES.length).toBeGreaterThan(50);
    for (const h of HOUSES) expect(wallRatio(h.x - CAPITAL_X, h.z - CAPITAL_Z)).toBeLessThan(0.95);
  });

  it("建物・露店・城の中には入れない", () => {
    for (const h of HOUSES) expect(inCapitalObstacle(h.x, h.z)).toBe(true);
    for (const bd of BUILDINGS) expect(inCapitalObstacle(PLAZA_X + bd.dx, PLAZA_Z + bd.dz), bd.id).toBe(true);
    expect(inCapitalObstacle(...at(CASTLE.dx, CASTLE.dz))).toBe(true);
    // 凱旋門の柱には当たり、真ん中は通れる
    expect(inCapitalObstacle(...at(TRIUMPH_ARCH.dx + 10, TRIUMPH_ARCH.dz))).toBe(true);
    expect(inCapitalObstacle(...at(TRIUMPH_ARCH.dx, TRIUMPH_ARCH.dz))).toBe(false);
  });

  it("家に向かって歩いても、壁の手前で止まる", () => {
    for (const h of HOUSES.slice(0, 40)) {
      const fx = Math.sin(h.yaw);
      const fz = Math.cos(h.yaw);
      // 正面の少し前から、家の中心へ向かって歩く
      const sx = h.x + fx * (h.d / 2 + 2);
      const sz = h.z + fz * (h.d / 2 + 2);
      if (!walkable(sx, sz)) continue;
      const s = createMoveState(sx, sz);
      for (let i = 0; i < 120; i++) stepMovement(s, { mx: -fx, mz: -fz, dodge: false }, SIM_DT, walkable);
      expect(inCapitalObstacle(s.x, s.z)).toBe(false);
      expect(Math.hypot(s.x - h.x, s.z - h.z)).toBeGreaterThan(h.d / 2);
    }
  });

  it("城壁は門のところだけ通れる", () => {
    expect(inCapitalObstacle(...at(-150, 0))).toBe(true);
    expect(inCapitalObstacle(...at(0, -104))).toBe(true);
    expect(walkable(...at(0, TRIUMPH_ARCH.dz + 10))).toBe(true);
  });

  it("NPC・転移の石碑・出現位置は歩ける場所にある", () => {
    for (const n of NPCS) {
      const p = npcSpot(n);
      expect(walkable(p.x, p.z), n.id).toBe(true);
    }
    expect(walkable(STELE_X, STELE_Z)).toBe(true);
    expect(walkable(SPAWN_X, SPAWN_Z)).toBe(true);
    expect(walkable(HARBOR_X, HARBOR_Z)).toBe(true);
  });

  it("NPC には広場や通りから歩いて行ける", () => {
    for (const n of NPCS.filter((n) => n.id !== "harbor_boatman")) {
      const p = npcSpot(n);
      // 広場の南を東西に歩いてから、その NPC のほうへ向かう（広場より北なら噴水の東を回る）
      const north = p.z > PLAZA_Z + 10;
      const lane = north ? CAPITAL_X + 8 : p.x;
      const r = walkRoute([[SPAWN_X + 8, SPAWN_Z + 4], [SPAWN_X + 12, SPAWN_Z + 6], [lane, SPAWN_Z + 6], [lane, p.z], [p.x, p.z]]);
      expect(Math.hypot(r.x - p.x, r.z - p.z), n.id).toBeLessThan(4);
    }
  });

  it("北門の外から大通りと広場を通り、坂を上って城の前まで歩いて行ける", () => {
    const route = [at(0, 125), at(0, 60), at(10, 34), at(10, 6), at(0, -6), at(CASTLE_FRONT.dx, CASTLE_FRONT.dz)];
    const r = walkRoute(route);
    expect(r.reached).toBe(route.length - 1);
    // 城の前は広場より約30m高い
    expect(groundHeight(data, r.x, r.z) - groundHeight(data, PLAZA_X, PLAZA_Z)).toBeGreaterThan(25);
  });

  it("城の前から港への坂道と南東の門を通り、港まで歩いて下りられる", () => {
    const route = [at(CASTLE_FRONT.dx, CASTLE_FRONT.dz), ...HARBOR_ROAD.map(([x, z]) => at(x, z)), [HARBOR_X, HARBOR_Z] as [number, number]];
    const r = walkRoute(route);
    expect(r.reached).toBe(route.length - 1);
    expect(groundHeight(data, r.x, r.z)).toBeLessThan(6);
  });
});
