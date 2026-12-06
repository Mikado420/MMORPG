import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { bakeTemplate, paint } from "../modelKit";
import type { Terrain } from "../terrain/terrain";
import { CITY, DECOR_COLORS as C } from "./decorConfig";
import { type Placement, placeAll } from "./thin";

/** 楕円の上の点（パラメータ角 t。北が π/2） */
function ringPoint(t: number): { x: number; z: number } {
  return { x: CITY.cx + Math.cos(t) * CITY.radiusX, z: CITY.cz + Math.sin(t) * CITY.radiusZ };
}

/** 門の近くか（門の幅の半分より近い） */
function nearGate(x: number, z: number, margin: number): boolean {
  return CITY.gateAngles.some((t) => {
    const g = ringPoint(t);
    return Math.hypot(x - g.x, z - g.z) < CITY.gateWidth / 2 + margin;
  });
}

function tower(scene: Scene, name: string, radius: number, height: number, roofColor: string): Mesh {
  const body = paint(CreateCylinder(`${name}-b`, { height: height + CITY.wallFoot, diameter: radius * 2, tessellation: 10 }, scene), C.wall);
  body.position.y = (height - CITY.wallFoot) / 2;
  const roof = paint(CreateCylinder(`${name}-r`, { height: radius * 1.6, diameterTop: 0, diameterBottom: radius * 2.5, tessellation: 10 }, scene), roofColor);
  roof.position.y = height + radius * 0.8;
  return bakeTemplate(scene, name, [body, roof]);
}

/** 王都の城壁（門を3つ空けた楕円）と見張り塔。足元は地面の下まで埋める */
function createWalls(scene: Scene, terrain: Terrain): void {
  const perimeter = Math.PI * (3 * (CITY.radiusX + CITY.radiusZ) - Math.sqrt((3 * CITY.radiusX + CITY.radiusZ) * (CITY.radiusX + 3 * CITY.radiusZ)));
  const n = Math.round(perimeter / CITY.wallSegment);
  const walls: Placement[] = [];
  const caps: Placement[] = [];
  const towers: Placement[] = [];
  const gateTowers: Placement[] = [];
  const total = CITY.wallHeight + CITY.wallFoot;
  for (let i = 0; i < n; i++) {
    const a = ringPoint((i / n) * Math.PI * 2);
    const b = ringPoint(((i + 1) / n) * Math.PI * 2);
    const x = (a.x + b.x) / 2;
    const z = (a.z + b.z) / 2;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = -Math.atan2(b.z - a.z, b.x - a.x);
    // 区間の両端の高い方に合わせる（坂でも壁の上端がそろい、下は埋める）
    const ground = Math.max(terrain.standHeight(a.x, a.z), terrain.standHeight(b.x, b.z), terrain.standHeight(x, z));
    if (!nearGate(x, z, 0)) {
      walls.push({ x, y: ground - CITY.wallFoot + total / 2, z, yaw, sx: len + 0.4, sy: total, sz: CITY.wallThickness });
      caps.push({ x, y: ground + CITY.wallHeight + 0.35, z, yaw, sx: len + 0.4, sy: 0.7, sz: CITY.wallThickness + 0.9 });
    }
    if (i % CITY.towerEvery === 0 && !nearGate(a.x, a.z, 6)) {
      towers.push({ x: a.x, y: ground, z: a.z, yaw: 0, sx: 1, sy: 1, sz: 1 });
    }
  }
  for (const t of CITY.gateAngles) {
    for (const side of [-1, 1]) {
      const p = ringPoint(t + (side * (CITY.gateWidth / 2 + CITY.towerRadius)) / CITY.radiusX);
      gateTowers.push({ x: p.x, y: terrain.standHeight(p.x, p.z), z: p.z, yaw: 0, sx: 1, sy: 1, sz: 1 });
    }
  }
  placeAll(bakeTemplate(scene, "wall", [paint(CreateBox("wall-b", { size: 1 }, scene), C.wall)]), walls);
  placeAll(bakeTemplate(scene, "wallCap", [paint(CreateBox("cap-b", { size: 1 }, scene), C.wallTop)]), caps);
  placeAll(tower(scene, "tower", CITY.towerRadius, CITY.towerHeight, C.towerRoof), towers);
  placeAll(tower(scene, "gateTower", CITY.towerRadius * 1.15, CITY.towerHeight + 5, C.towerRoof), gateTowers);
}

/** 王都の城（仮の形）。遠くからでも見えるよう大きくする。出現位置の南側に建つ */
function createCastle(scene: Scene, terrain: Terrain): void {
  const w = CITY.castleWidth;
  const d = CITY.castleDepth;
  const h = CITY.castleHeight;
  const x = CITY.cx;
  const z = CITY.cz + CITY.castleOffsetZ;
  const ground = terrain.standHeight(x, z);
  const parts: Mesh[] = [];
  const box = (name: string, color: string, bw: number, bh: number, bd: number, px: number, py: number, pz: number): void => {
    const m = paint(CreateBox(name, { width: bw, height: bh, depth: bd }, scene), color);
    m.position.set(px, py, pz);
    parts.push(m);
  };
  const cone = (name: string, color: string, r: number, ch: number, px: number, py: number, pz: number): void => {
    const m = paint(CreateCylinder(name, { height: ch, diameterTop: 0, diameterBottom: r * 2, tessellation: 10 }, scene), color);
    m.position.set(px, py, pz);
    parts.push(m);
  };
  const post = (name: string, color: string, r: number, ph: number, px: number, py: number, pz: number): void => {
    const m = paint(CreateCylinder(name, { height: ph, diameter: r * 2, tessellation: 10 }, scene), color);
    m.position.set(px, py, pz);
    parts.push(m);
  };

  // 土台（地面に埋まる）と本館、門
  box("c-base", C.castleShade, w + 6, 10, d + 6, 0, -1, 0);
  box("c-hall", C.castle, w, h, d, 0, 4 + h / 2, 0);
  box("c-gate", C.wallTop, 7, 9, 1, 0, 4 + 4.5, -d / 2 - 0.3);
  // 四隅の塔
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = (sx * w) / 2;
      const pz = (sz * d) / 2;
      post(`c-t${sx}${sz}`, C.castle, 4.5, h + 14, px, (h + 14) / 2 + 4 - 0.5, pz);
      cone(`c-tr${sx}${sz}`, C.castleRoof, 5.8, 10, px, h + 14 + 4 + 4.5, pz);
    }
  }
  // 中央の高い塔と金の飾り・旗
  post("c-keep", C.castle, 6, CITY.castleTowerHeight - h, 0, h + 4 + (CITY.castleTowerHeight - h) / 2, 0);
  cone("c-keep-roof", C.castleRoof, 8, 14, 0, CITY.castleTowerHeight + 4 + 7, 0);
  const orb = paint(CreateSphere("c-orb", { diameter: 2, segments: 6 }, scene), C.gold);
  orb.position.set(0, CITY.castleTowerHeight + 4 + 15, 0);
  parts.push(orb);
  post("c-pole", C.gold, 0.15, 7, 0, CITY.castleTowerHeight + 4 + 18.5, 0);
  box("c-flag", C.towerRoof, 4, 2.4, 0.15, 2, CITY.castleTowerHeight + 4 + 20.5, 0);

  const castle = bakeTemplate(scene, "castle", parts, 0.1);
  castle.isVisible = true;
  castle.position.set(x, ground, z);
  castle.freezeWorldMatrix();
}

/** 王都の城壁と城を置く（見た目だけで当たり判定はない） */
export function createCity(scene: Scene, terrain: Terrain): void {
  createWalls(scene, terrain);
  createCastle(scene, terrain);
}
