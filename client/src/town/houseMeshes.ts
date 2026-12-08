import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { HOUSES, type HouseDef } from "@mmorpg/shared";
import { type Placement, placeAll } from "../decor/thin";
import type { GraphicsLevel } from "../graphics";
import { bakeTemplate, paint } from "../modelKit";
import type { Terrain } from "../terrain/terrain";
import { HOUSE_DETAIL, HOUSE_LOOK as L } from "./capitalConfig";

// 王都の家並み。同じ形（壁・屋根・土台・窓・戸）はまとめて1回で描き、色ごとに分けるだけにする（スマホの軽さのため）

/** 1辺1mの箱（足元の中心が原点） */
function unitBox(scene: Scene, name: string, color: string): Mesh {
  const m = paint(CreateBox(`${name}-b`, { size: 1 }, scene), color);
  m.position.y = 0.5;
  return bakeTemplate(scene, name, [m]);
}

/** 切妻屋根の形：幅1・高さ1・奥行き1の三角柱（棟は x の向き、下の面が原点） */
function unitRoof(scene: Scene, name: string, color: string): Mesh {
  const m = paint(CreateCylinder(`${name}-p`, { height: 1, diameter: 1, tessellation: 3 }, scene), color);
  m.rotation.z = Math.PI / 2;
  m.scaling.set(1 / 0.75, 1, 1 / 0.866);
  m.position.y = 0.25 / 0.75;
  return bakeTemplate(scene, name, [m]);
}

/** 窓の形（ガラスと窓台。arch なら上を半円にする）。正面は +z、原点は窓の下端の中心 */
function windowTemplate(scene: Scene, name: string, arch: boolean): Mesh {
  const parts: Mesh[] = [];
  const h = arch ? L.windowH - L.windowW / 2 : L.windowH;
  const glass = paint(CreateBox(`${name}-g`, { width: L.windowW, height: h, depth: 0.2 }, scene), L.glass);
  glass.position.y = h / 2;
  parts.push(glass);
  if (arch) {
    const top = paint(CreateCylinder(`${name}-a`, { height: 0.2, diameter: L.windowW, tessellation: 10 }, scene), L.glass);
    top.rotation.x = Math.PI / 2;
    top.position.y = h;
    parts.push(top);
  }
  const sill = paint(CreateBox(`${name}-s`, { width: L.windowW + 0.4, height: 0.18, depth: 0.4 }, scene), L.frame);
  sill.position.y = -0.09;
  parts.push(sill);
  return bakeTemplate(scene, name, parts);
}

/** よろい戸（窓の左右の板） */
function shutterTemplate(scene: Scene, name: string, color: string): Mesh {
  const parts = [-1, 1].map((s) => {
    const m = paint(CreateBox(`${name}-${s}`, { width: 0.5, height: L.windowH, depth: 0.12 }, scene), color);
    m.position.set(s * (L.windowW / 2 + 0.3), L.windowH / 2, 0);
    return m;
  });
  return bakeTemplate(scene, name, parts);
}

/** 窓辺の花の箱（箱と、上に咲く花） */
function flowerTemplate(scene: Scene): Mesh {
  const box = paint(CreateBox("fb-b", { width: L.windowW + 0.3, height: 0.35, depth: 0.45 }, scene), L.flowerBox);
  box.position.y = -0.25;
  const parts: Mesh[] = [box];
  for (const x of [-0.4, 0, 0.4]) {
    const f = paint(CreateSphere(`fb-f${x}`, { diameter: 0.35, segments: 3 }, scene), L.flowers);
    f.position.set(x, 0.05, 0);
    parts.push(f);
  }
  return bakeTemplate(scene, "flowerBox", parts);
}

/** 家の中で local (lx, ly, lz) にある点を、世界の置き場所にする（向きは家と同じ） */
export function at(h: HouseDef, ground: number, lx: number, ly: number, lz: number, sx = 1, sy = 1, sz = 1): Placement {
  const c = Math.cos(h.yaw);
  const s = Math.sin(h.yaw);
  return { x: h.x + lx * c + lz * s, y: ground + ly, z: h.z - lx * s + lz * c, yaw: h.yaw, sx, sy, sz };
}

/** 家の4隅の地面の高さ：いちばん高い所（top）と低い所（low） */
export function houseGround(h: HouseDef, terrain: Terrain): { top: number; low: number } {
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => {
    const p = at(h, 0, (a! * h.w) / 2, 0, (b! * h.d) / 2);
    return terrain.standHeight(p.x, p.z);
  });
  return { top: Math.max(...corners), low: Math.min(...corners) };
}

/** 王都の家をすべて置く。画質が低いほど窓や飾りを減らす（家そのものは当たり判定があるので減らさない） */
export function createHouses(scene: Scene, terrain: Terrain, level: GraphicsLevel): void {
  const detail = HOUSE_DETAIL[level];
  const bodies: Placement[][] = L.walls.map(() => []);
  const roofs: Placement[][] = L.roofs.map(() => []);
  const bases: Placement[] = [];
  const doors: Placement[] = [];
  const windows: Placement[][] = [[], []];
  const shutters: Placement[][] = L.shutters.map(() => []);
  const flowers: Placement[] = [];
  for (const h of HOUSES) {
    // 4隅の高さ：いちばん高い所を床にし、いちばん低い所まで土台の石垣を伸ばす（斜面に段々に建つ）
    const { top, low } = houseGround(h, terrain);
    const baseH = top - low + L.foundationFoot + 0.4;
    bases.push(at(h, top, 0, 0.4 - baseH, 0, h.w + 0.5, baseH, h.d + 0.5));
    const floor = top + 0.4;
    bodies[h.wall % L.walls.length]!.push(at(h, floor, 0, 0, 0, h.w, h.h, h.d));
    roofs[h.roof % L.roofs.length]!.push(at(h, floor, 0, h.h, 0, h.w + L.roofOver, L.roofHeight, h.d + L.roofOver));
    doors.push(at(h, floor, 0, 0, h.d / 2, 1, 1, 1));
    // 各階に縦長の窓を等間隔に並べる（1階は戸のある所をあける）
    const n = Math.max(2, Math.floor(h.w / L.windowSpacing));
    const arch = h.style % 2;
    const faces = detail.backWindows ? [1, -1] : [1];
    for (let f = 0; f < h.floors; f++) {
      for (let i = 0; i < n; i++) {
        const lx = (i - (n - 1) / 2) * (h.w / n);
        if (f === 0 && Math.abs(lx) < 1.2) continue;
        const ly = f * (h.h / h.floors) + L.sillY;
        for (const side of faces) {
          const p = at(h, floor, lx * side, ly, side * (h.d / 2 + 0.06));
          if (side < 0) p.yaw += Math.PI;
          windows[arch]!.push(p);
          if (!detail.extras || side < 0) continue;
          if (h.style === 2) shutters[h.wall % shutters.length]!.push(p);
          if (h.style === 3 && f > 0) flowers.push(p);
        }
      }
    }
  }
  L.walls.forEach((c, i) => placeAll(unitBox(scene, `houseWall${i}`, c), bodies[i]!));
  L.roofs.forEach((c, i) => placeAll(unitRoof(scene, `houseRoof${i}`, c), roofs[i]!));
  placeAll(unitBox(scene, "houseBase", L.foundation), bases);
  const door = paint(CreateBox("hd-b", { width: 1.5, height: 2.6, depth: 0.25 }, scene), L.door);
  door.position.y = 1.3;
  placeAll(bakeTemplate(scene, "houseDoor", [door]), doors);
  placeAll(windowTemplate(scene, "houseWindow", false), windows[0]!);
  placeAll(windowTemplate(scene, "houseWindowArch", true), windows[1]!);
  L.shutters.forEach((c, i) => placeAll(shutterTemplate(scene, `houseShutter${i}`, c), shutters[i]!));
  placeAll(flowerTemplate(scene), flowers);
}
