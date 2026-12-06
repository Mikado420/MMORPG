import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import type { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { CAVE_CORRIDORS, CAVE_HALLS } from "@mmorpg/shared";
import { bakeTemplate, paint } from "../modelKit";
import { CAVE_LOOK } from "./caveConfig";
import { createCaveProps, type CaveProps } from "./caveProps";

/** 壁の岩を置く場所1つぶん（床の端の点） */
interface WallSpot {
  x: number;
  z: number;
}

/** (x, z) が、広間か通路の床（壁の内側）にあるか。margin だけ広げて見る */
function onFloor(x: number, z: number, margin: number): boolean {
  for (const h of CAVE_HALLS) if (Math.hypot(x - h.x, z - h.z) < h.r + margin) return true;
  for (const c of CAVE_CORRIDORS) {
    const dx = c.bx - c.ax;
    const dz = c.bz - c.az;
    const t = Math.max(0, Math.min(1, ((x - c.ax) * dx + (z - c.az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - (c.ax + dx * t), z - (c.az + dz * t)) < c.halfWidth + margin) return true;
  }
  return false;
}

/**
 * 広間の円と通路の帯の外側に、step（m）ごとに点を取る（offset は壁からの距離）。
 * ほかの広間・通路の床に入る点（つながっている口）は取らない
 */
function wallSpots(step: number, offset: number): WallSpot[] {
  const spots: WallSpot[] = [];
  const keep = (x: number, z: number) => {
    if (!onFloor(x, z, offset - 0.3)) spots.push({ x, z });
  };
  for (const h of CAVE_HALLS) {
    const r = h.r + offset;
    const n = Math.ceil((Math.PI * 2 * r) / step);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      keep(h.x + Math.sin(a) * r, h.z + Math.cos(a) * r);
    }
  }
  for (const c of CAVE_CORRIDORS) {
    const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
    const dx = (c.bx - c.ax) / len;
    const dz = (c.bz - c.az) / len;
    for (let t = 0; t <= len; t += step) {
      for (const s of [-1, 1]) keep(c.ax + dx * t - dz * s * (c.halfWidth + offset), c.az + dz * t + dx * s * (c.halfWidth + offset));
    }
  }
  return spots;
}

/** 床：広間の円と通路の帯を、1つのメッシュにまとめる */
function createFloor(scene: Scene): Mesh {
  const parts: Mesh[] = [];
  CAVE_HALLS.forEach((h, i) => {
    const disc = paint(CreateDisc(`caveHall${i}`, { radius: h.r + 0.6, tessellation: 40 }, scene), CAVE_LOOK.floor);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(h.x, 0, h.z);
    parts.push(disc);
  });
  CAVE_CORRIDORS.forEach((c, i) => {
    const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
    const g = paint(CreateGround(`caveCorridor${i}`, { width: (c.halfWidth + 0.6) * 2, height: len }, scene), CAVE_LOOK.corridor);
    g.position.set((c.ax + c.bx) / 2, -0.01, (c.az + c.bz) / 2);
    g.rotation.y = Math.atan2(c.bx - c.ax, c.bz - c.az);
    parts.push(g);
  });
  const floor = bakeTemplate(scene, "caveFloor", parts);
  floor.isVisible = true;
  floor.freezeWorldMatrix();
  return floor;
}

/** 壁の岩：角ばった岩を、床の端にそって並べる（インスタンスで描く回数を減らす） */
function createWalls(scene: Scene, quality: number): void {
  const rand = mulberry(7);
  const rocks = CAVE_LOOK.rocks.map((color, i) => bakeTemplate(scene, `caveRock${i}`, [paint(CreateIcoSphere(`caveRockShape${i}`, { radius: 1, subdivisions: 1, flat: true }, scene), color)]));
  const rows: Array<{ step: number; offset: number; size: number; height: number }> = [
    { step: 1.5, offset: 0.7, size: 1.1, height: 1.6 },
    { step: 2.6 / Math.max(0.5, quality), offset: 2.4, size: 1.8, height: 2.6 },
  ];
  let n = 0;
  for (const row of rows) {
    for (const s of wallSpots(row.step, row.offset)) {
      const rock = rocks[n++ % rocks.length]!.createInstance(`caveWall${n}`);
      const k = row.size * (0.8 + rand() * 0.5);
      rock.position.set(s.x, row.height * 0.35, s.z);
      rock.scaling.set(k, row.height * (0.8 + rand() * 0.5), k);
      rock.rotation.y = rand() * Math.PI * 2;
      rock.isPickable = false;
      rock.freezeWorldMatrix();
    }
  }
}

/** いつも同じ並びになる乱数 */
function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * ゴブリンの洞窟の景色を作る：暗い空と霧、弱い光、床、壁の岩、松明・光る石、出口の光、宝箱。
 * quality（?deco=）で壁の外側の岩を減らせる。宝箱・帰り道の光を出し入れするものを返す
 */
export function createCaveScene(scene: Scene, quality: number): CaveProps {
  const bg = Color3.FromHexString(CAVE_LOOK.background);
  scene.clearColor = Color4.FromColor3(bg, 1);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogColor = bg;
  scene.fogStart = CAVE_LOOK.fogStart;
  scene.fogEnd = CAVE_LOOK.fogEnd;
  const hemi = scene.getLightByName("hemi") as HemisphericLight | null;
  if (hemi) {
    hemi.intensity = CAVE_LOOK.lightIntensity;
    hemi.diffuse = Color3.FromHexString(CAVE_LOOK.light);
    hemi.groundColor = Color3.FromHexString(CAVE_LOOK.lightGround);
  }
  const sun = scene.getLightByName("sun") as DirectionalLight | null;
  if (sun) sun.intensity = CAVE_LOOK.sunIntensity;

  createFloor(scene);
  createWalls(scene, quality);
  return createCaveProps(scene, quality);
}
