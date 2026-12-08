// 王都の当たり判定（第8段階 H5）：家・名前のある建物・露店・城・凱旋門の柱・噴水・城壁と見張り塔。
// client の予測と server で同じものを使う（walkable.ts の isWalkable から呼ぶ）。建物の中には入れない

import { PLAYER_RADIUS } from "./constants.js";
import { HOUSES } from "./capitalHouses.js";
import { CAPITAL_GATES, CAPITAL_WALL, CAPITAL_X, CAPITAL_Z, CASTLE, TRIUMPH_ARCH, wallPoint, wallRatio, wallTowers } from "./capitalLayout.js";
import { BUILDINGS, FOUNTAIN_RADIUS, PLAZA_X, PLAZA_Z } from "./town.js";

/** 当たりの形（王都の中心からの差、m）。四角は東西南北にそろっている */
export type CapitalObstacle =
  | { kind: "box"; minX: number; maxX: number; minZ: number; maxZ: number }
  | { kind: "circle"; x: number; z: number; r: number };

/** 当たりを調べるマスの大きさ（m）と、王都のまわりの範囲（中心からの差） */
const CELL = 8;
const HALF_X = CAPITAL_WALL.radiusX + 12;
const NORTH = CAPITAL_WALL.radiusZ + 12;
const SOUTH = -CAPITAL_WALL.radiusZ - 12;
const COLS = Math.ceil((HALF_X * 2) / CELL);
const ROWS = Math.ceil((NORTH - SOUTH) / CELL);

function box(cx: number, cz: number, hx: number, hz: number): CapitalObstacle {
  return { kind: "box", minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz };
}

/** 向き（東西南北）に合わせて、幅と奥行きを東西・南北の半分の長さに直す */
function footprint(cx: number, cz: number, w: number, d: number, yaw: number): CapitalObstacle {
  const side = Math.abs(Math.sin(yaw)) > 0.5;
  return box(cx, cz, (side ? d : w) / 2, (side ? w : d) / 2);
}

/** 王都の当たりの形の一覧（城壁は別に式で調べる） */
export function capitalObstacles(): CapitalObstacle[] {
  const out: CapitalObstacle[] = [];
  for (const h of HOUSES) out.push(footprint(h.x - CAPITAL_X, h.z - CAPITAL_Z, h.w, h.d, h.yaw));
  for (const b of BUILDINGS) out.push(footprint(PLAZA_X + b.dx - CAPITAL_X, PLAZA_Z + b.dz - CAPITAL_Z, b.w, b.d, b.yaw));
  out.push(box(CASTLE.dx, CASTLE.dz, CASTLE.w / 2, CASTLE.d / 2));
  // 凱旋門の左右の柱（真ん中を通り抜ける）
  const a = TRIUMPH_ARCH;
  for (const s of [-1, 1]) out.push(box(a.dx + s * (a.passage / 2 + a.pier / 2), a.dz, a.pier / 2, a.depth / 2));
  out.push({ kind: "circle", x: PLAZA_X - CAPITAL_X, z: PLAZA_Z - CAPITAL_Z, r: FOUNTAIN_RADIUS });
  for (const t of wallTowers()) out.push({ kind: "circle", x: t.x, z: t.z, r: CAPITAL_WALL.towerRadius });
  for (const g of CAPITAL_GATES) {
    if (g.id === "north") continue;
    // 門の左右の塔
    for (const s of [-1, 1]) {
      const p = wallPoint(g.angle + (s * (g.width / 2 + CAPITAL_WALL.towerRadius)) / CAPITAL_WALL.radiusX);
      out.push({ kind: "circle", x: p.x, z: p.z, r: CAPITAL_WALL.towerRadius });
    }
  }
  return out;
}

/** マスごとの当たりの形（近くのものだけを調べるため） */
const GRID: CapitalObstacle[][] = (() => {
  const grid: CapitalObstacle[][] = Array.from({ length: COLS * ROWS }, () => []);
  const m = PLAYER_RADIUS;
  for (const o of capitalObstacles()) {
    const [minX, maxX, minZ, maxZ] = o.kind === "box" ? [o.minX, o.maxX, o.minZ, o.maxZ] : [o.x - o.r, o.x + o.r, o.z - o.r, o.z + o.r];
    const c0 = Math.max(0, Math.floor((minX - m + HALF_X) / CELL));
    const c1 = Math.min(COLS - 1, Math.floor((maxX + m + HALF_X) / CELL));
    const r0 = Math.max(0, Math.floor((minZ - m - SOUTH) / CELL));
    const r1 = Math.min(ROWS - 1, Math.floor((maxZ + m - SOUTH) / CELL));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r * COLS + c]!.push(o);
  }
  return grid;
})();

/** 城壁（門のところは空いている）に当たるか。中心からの差で渡す */
function hitsWall(dx: number, dz: number): boolean {
  const { radiusX: a, radiusZ: b, thickness } = CAPITAL_WALL;
  const r = wallRatio(dx, dz);
  if (r < 0.8 || r > 1.2) return false;
  // 楕円の線までのおおよその距離（楕円の式の傾きで割る）
  const grad = Math.hypot(dx / (a * a), dz / (b * b)) / r;
  if (Math.abs(r - 1) / grad > thickness / 2 + PLAYER_RADIUS) return false;
  return !CAPITAL_GATES.some((g) => {
    const p = wallPoint(g.angle);
    return Math.hypot(dx - p.x, dz - p.z) < g.width / 2;
  });
}

/** (x, z)（m）が王都の建物・露店・城・城壁などの中か（キャラの太さぶん広げて調べる） */
export function inCapitalObstacle(x: number, z: number): boolean {
  const dx = x - CAPITAL_X;
  const dz = z - CAPITAL_Z;
  if (dx < -HALF_X || dx >= HALF_X || dz < SOUTH || dz >= NORTH) return false;
  if (hitsWall(dx, dz)) return true;
  const cell = GRID[Math.floor((dz - SOUTH) / CELL) * COLS + Math.floor((dx + HALF_X) / CELL)];
  if (!cell) return false;
  const m = PLAYER_RADIUS;
  for (const o of cell) {
    if (o.kind === "box") {
      if (dx > o.minX - m && dx < o.maxX + m && dz > o.minZ - m && dz < o.maxZ + m) return true;
    } else if ((dx - o.x) ** 2 + (dz - o.z) ** 2 < (o.r + m) ** 2) {
      return true;
    }
  }
  return false;
}
