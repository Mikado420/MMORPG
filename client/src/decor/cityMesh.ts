import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { CAPITAL_GATES, CAPITAL_WALL, CAPITAL_X, CAPITAL_Z, wallPoint, wallTowers } from "@mmorpg/shared";
import { bakeTemplate, paint } from "../modelKit";
import type { Terrain } from "../terrain/terrain";
import { CAPITAL_LOOK as C } from "../town/capitalConfig";
import { createCastle, createTriumphArch } from "./castleMesh";
import { type Placement, placeAll } from "./thin";

/** 城壁の上の点（世界の位置） */
function ringPoint(t: number): { x: number; z: number } {
  const p = wallPoint(t);
  return { x: CAPITAL_X + p.x, z: CAPITAL_Z + p.z };
}

/** 門の空いている所か（門の幅の半分より近い） */
function inGate(x: number, z: number): boolean {
  return CAPITAL_GATES.some((g) => {
    const p = ringPoint(g.angle);
    return Math.hypot(x - p.x, z - p.z) < g.width / 2;
  });
}

function tower(scene: Scene, name: string, radius: number, height: number): Mesh {
  const body = paint(CreateCylinder(`${name}-b`, { height: height + C.wallFoot, diameter: radius * 2, tessellation: 10 }, scene), C.wall);
  body.position.y = (height - C.wallFoot) / 2;
  const roof = paint(CreateCylinder(`${name}-r`, { height: radius * 1.6, diameterTop: 0, diameterBottom: radius * 2.5, tessellation: 10 }, scene), C.towerRoof);
  roof.position.y = height + radius * 0.8;
  return bakeTemplate(scene, name, [body, roof]);
}

/** 王都の城壁（門を空けた楕円）と見張り塔。足元は地面の下まで埋める（当たり判定は shared の capitalCollision.ts） */
function createWalls(scene: Scene, terrain: Terrain): void {
  const { radiusX: a, radiusZ: b, thickness, towerRadius } = CAPITAL_WALL;
  const perimeter = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
  const n = Math.round(perimeter / C.wallSegment);
  const walls: Placement[] = [];
  const caps: Placement[] = [];
  const total = C.wallHeight + C.wallFoot;
  for (let i = 0; i < n; i++) {
    const p = ringPoint((i / n) * Math.PI * 2);
    const q = ringPoint(((i + 1) / n) * Math.PI * 2);
    const x = (p.x + q.x) / 2;
    const z = (p.z + q.z) / 2;
    if (inGate(x, z) || inGate(p.x, p.z) || inGate(q.x, q.z)) continue;
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    const yaw = -Math.atan2(q.z - p.z, q.x - p.x);
    // 区間の両端の高い方に合わせる（坂でも壁の上端がそろい、下は埋める）
    const ground = Math.max(terrain.standHeight(p.x, p.z), terrain.standHeight(q.x, q.z), terrain.standHeight(x, z));
    walls.push({ x, y: ground - C.wallFoot + total / 2, z, yaw, sx: len + 0.4, sy: total, sz: thickness });
    caps.push({ x, y: ground + C.wallHeight + 0.35, z, yaw, sx: len + 0.4, sy: 0.7, sz: thickness + 0.9 });
  }
  const towers: Placement[] = wallTowers().map((t) => {
    const x = CAPITAL_X + t.x;
    const z = CAPITAL_Z + t.z;
    return { x, y: terrain.standHeight(x, z), z, yaw: 0, sx: 1, sy: 1, sz: 1 };
  });
  // 北東・北西の門と、港へ下りる南東の小さな門の左右の塔（北は凱旋門）
  const gateTowers: Placement[] = [];
  for (const g of CAPITAL_GATES) {
    if (g.id === "north") continue;
    const small = g.id === "harbor" ? 0.85 : 1;
    for (const side of [-1, 1]) {
      const p = ringPoint(g.angle + (side * (g.width / 2 + towerRadius)) / a);
      gateTowers.push({ x: p.x, y: terrain.standHeight(p.x, p.z), z: p.z, yaw: 0, sx: small, sy: small, sz: small });
    }
  }
  const box = (name: string, color: string): Mesh => bakeTemplate(scene, name, [paint(CreateBox(`${name}-b`, { size: 1 }, scene), color)]);
  placeAll(box("wall", C.wall), walls);
  placeAll(box("wallCap", C.wallTop), caps);
  placeAll(tower(scene, "tower", towerRadius, C.towerHeight), towers);
  placeAll(tower(scene, "gateTower", towerRadius * 1.15, C.towerHeight + 5), gateTowers);
}

/** 王都の城壁・凱旋門・丘の上の城を置く（当たり判定は shared） */
export function createCity(scene: Scene, terrain: Terrain): void {
  createWalls(scene, terrain);
  createTriumphArch(scene, terrain);
  createCastle(scene, terrain);
}
