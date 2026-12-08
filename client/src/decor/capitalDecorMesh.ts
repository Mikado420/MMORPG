import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { BUNTING_LINES, CAPITAL_DECOR, CAPITAL_X, CAPITAL_Z, HOUSES, type CapitalDecorKind } from "@mmorpg/shared";
import type { GraphicsLevel } from "../graphics";
import { bakeTemplate, paint } from "../modelKit";
import type { Terrain } from "../terrain/terrain";
import { DECOR_LOOK as L, DECOR_TIER } from "../town/decorLook";
import { at, houseGround } from "../town/houseMeshes";
import { Parts } from "../town/parts";
import { Occluders } from "./occluders";
import { type Placement, placeAll, seededRandom } from "./thin";

// 王都の飾り：同じ形は1つの元の形から、まとめて1回で描く（スマホの軽さのため）。数と置き場所は shared の capitalDecor.ts

function tree(scene: Scene): Mesh {
  const p = new Parts(scene);
  p.cyl(L.trunk, 0.45, 0.7, L.treeHeight, 0, L.treeHeight / 2, 0, 7);
  p.sphere(L.leaves[0], 4.6, 0, 4.9, 0, 0.9);
  p.sphere(L.leaves[1], 3.4, 0.9, 6.2, 0.3, 0.9);
  p.sphere(L.leaves[1], 3, -0.9, 5.9, -0.5, 0.9);
  return p.build("decorTree");
}

function lamp(scene: Scene): Mesh {
  const p = new Parts(scene);
  p.cyl(L.iron, 0.18, 0.3, L.lampPole, 0, L.lampPole / 2, 0, 8);
  p.box(L.lampHead, 0.6, 0.7, 0.6, 0, L.lampPole + 0.25, 0);
  p.cyl(L.iron, 0, 0.9, 0.4, 0, L.lampPole + 0.8, 0, 4);
  return p.build("decorLamp");
}

function pole(scene: Scene): Mesh {
  const p = new Parts(scene);
  p.cyl(L.iron, 0.16, 0.26, L.poleHeight, 0, L.poleHeight / 2, 0, 8);
  p.sphere(L.flagColors[1], 0.4, 0, L.poleHeight + 0.15, 0);
  return p.build("decorPole");
}

function flowerBed(scene: Scene): Mesh {
  const p = new Parts(scene);
  p.box(L.stone, 3.4, 0.5, 1.6, 0, 0.25, 0);
  p.box(L.soil, 3.1, 0.12, 1.3, 0, 0.52, 0);
  const rnd = seededRandom(7);
  for (let i = 0; i < 9; i++) p.sphere(L.flowers[i % L.flowers.length]!, 0.55, (rnd() - 0.5) * 2.8, 0.78, (rnd() - 0.5) * 1, 1);
  return p.build("decorFlowerBed");
}

function barrel(scene: Scene): Mesh {
  const p = new Parts(scene);
  p.cyl(L.wood, 0.85, 0.85, 1.1, 0, 0.55, 0, 10);
  for (const y of [0.3, 0.8]) p.cyl(L.hoop, 0.95, 0.95, 0.08, 0, y, 0, 10);
  return p.build("decorBarrel");
}

function crate(scene: Scene): Mesh {
  const p = new Parts(scene);
  p.box(L.wood, 1.1, 1, 1.1, 0, 0.5, 0);
  p.box(L.woodDark, 1.2, 0.1, 1.2, 0, 1.02, 0);
  return p.build("decorCrate");
}

function bench(scene: Scene): Mesh {
  const p = new Parts(scene);
  p.box(L.wood, 1.9, 0.12, 0.5, 0, 0.5, 0);
  p.box(L.wood, 1.9, 0.5, 0.1, 0, 0.9, -0.22);
  for (const s of [-1, 1]) p.box(L.iron, 0.1, 0.5, 0.45, s * 0.8, 0.25, 0);
  return p.build("decorBench");
}

/** 掲示板：2本の柱と板、貼り紙 */
function board(scene: Scene): Mesh {
  const p = new Parts(scene);
  for (const s of [-1, 1]) p.box(L.woodDark, 0.15, 2.8, 0.15, s * 1, 1.4, 0);
  p.box(L.wood, 2.4, 1.5, 0.1, 0, 1.9, 0);
  p.box(L.paper, 0.6, 0.8, 0.03, -0.7, 1.95, 0.07);
  p.box(L.paper, 0.5, 0.6, 0.03, 0.1, 2.1, 0.07);
  p.box(L.paper, 0.6, 0.7, 0.03, 0.8, 1.8, 0.07);
  return p.build("decorBoard");
}

/** 荷馬車：長い向きが東西。荷台に布の荷と、車輪 */
function cart(scene: Scene): Mesh {
  const p = new Parts(scene);
  p.box(L.wood, 3, 0.25, 1.5, 0, 0.85, 0);
  for (const s of [-1, 1]) p.box(L.woodDark, 3, 0.5, 0.1, 0, 1.2, s * 0.7);
  p.sphere(L.cloth, 1.6, -0.3, 1.5, 0, 0.7);
  for (const s of [-1, 1]) {
    const w = p.cyl(L.wheel, 1.2, 1.2, 0.14, s * 0.9, 0.6, 0.85, 12);
    w.rotation.x = Math.PI / 2;
    const w2 = p.cyl(L.wheel, 1.2, 1.2, 0.14, s * 0.9, 0.6, -0.85, 12);
    w2.rotation.x = Math.PI / 2;
  }
  p.box(L.woodDark, 2.2, 0.12, 0.12, 2.5, 0.7, 0.4, 0.15);
  p.box(L.woodDark, 2.2, 0.12, 0.12, 2.5, 0.7, -0.4, -0.15);
  return p.build("decorCart");
}

/** 三角の旗（上の辺が y=0、先が下。糸に沿う向きが z、薄い向きが x） */
function flag(scene: Scene, name: string, color: string): Mesh {
  const m = paint(CreateCylinder(`${name}-f`, { height: 0.04, diameter: 1, tessellation: 3 }, scene), color);
  m.scaling.set(1 / 0.75, 1, 1 / 0.866);
  m.rotation.z = -Math.PI / 2;
  m.position.y = -0.25 / 0.75;
  return bakeTemplate(scene, name, [m]);
}

function unitBox(scene: Scene, name: string, color: string): Mesh {
  const m = paint(CreateBox(`${name}-b`, { size: 1 }, scene), color);
  return bakeTemplate(scene, name, [m]);
}

const TEMPLATES: Record<Exclude<CapitalDecorKind, "bunting">, (scene: Scene) => Mesh> = { tree, lamp, flowerBed, barrel, crate, bench, board, cart };

/** 細くて、カメラとキャラの間に入ったら消すもの：[当たりの太さ（m）, 高さ（m）] */
const THIN: Partial<Record<CapitalDecorKind, readonly [number, number]>> = { tree: [1.6, 7.5], lamp: [0.4, 5.2] };

/** 王都の飾りをすべて置く。画質が低いほど数を減らす。街灯と旗の柱を、カメラが通るとき消すものとして返す */
export function createCapitalDecor(scene: Scene, terrain: Terrain, level: GraphicsLevel): Occluders {
  const tier = DECOR_TIER[level];
  const occluders = new Occluders();
  const world = (dx: number, dz: number): { x: number; y: number; z: number } => {
    const x = CAPITAL_X + dx;
    const z = CAPITAL_Z + dz;
    return { x, y: terrain.standHeight(x, z), z };
  };
  // 柱・街路樹・街灯・家具
  const groups = new Map<CapitalDecorKind, Placement[]>();
  for (const d of CAPITAL_DECOR) {
    if (d.tier > tier) continue;
    const list = groups.get(d.kind) ?? [];
    list.push({ ...world(d.dx, d.dz), yaw: d.yaw, sx: 1, sy: 1, sz: 1 });
    groups.set(d.kind, list);
  }
  for (const [kind, list] of groups) {
    if (kind === "bunting") continue;
    const mesh = TEMPLATES[kind](scene);
    const thin = THIN[kind];
    placeAll(mesh, list, thin !== undefined);
    if (thin) list.forEach((p, i) => occluders.add(mesh, i, p, thin[0], thin[1]));
  }
  createBunting(scene, terrain, tier, occluders, world);
  if (tier >= 1) createBanners(scene, terrain, tier);
  return occluders;
}

/** 通りの上に渡す三角の旗飾り：両端の柱と、たるんだ糸、色とりどりの旗 */
function createBunting(scene: Scene, terrain: Terrain, tier: number, occluders: Occluders, world: (dx: number, dz: number) => { x: number; y: number; z: number }): void {
  const poles: Placement[] = [];
  const strings: Placement[] = [];
  const flags: Placement[][] = L.flagColors.map(() => []);
  const SEG = 8;
  for (const line of BUNTING_LINES) {
    if (line.tier > tier) continue;
    const a = world(line.ax, line.az);
    const b = world(line.bx, line.bz);
    for (const e of [a, b]) poles.push({ ...e, yaw: 0, sx: 1, sy: 1, sz: 1 });
    // 糸の上の点（両端の柱の先から、中ほどが sag だけ下がる）
    const pointAt = (t: number): [number, number, number] => [
      a.x + (b.x - a.x) * t,
      a.y + L.poleHeight + (b.y - a.y) * t - 4 * L.sag * t * (1 - t),
      a.z + (b.z - a.z) * t,
    ];
    for (let k = 0; k < SEG; k++) {
      const p = pointAt(k / SEG);
      const q = pointAt((k + 1) / SEG);
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const dz = q[2] - p[2];
      const horiz = Math.hypot(dx, dz);
      strings.push({ x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2, yaw: Math.atan2(dx, dz), pitch: -Math.atan2(dy, horiz), sx: 0.06, sy: 0.06, sz: Math.hypot(horiz, dy) });
    }
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(2, Math.floor(len / L.flagGap));
    for (let i = 0; i < n; i++) {
      const [x, y, z] = pointAt((i + 0.5) / n);
      flags[i % flags.length]!.push({ x, y, z, yaw: Math.atan2(b.x - a.x, b.z - a.z), sx: 1, sy: L.flagH, sz: L.flagW });
    }
  }
  const poleMesh = pole(scene);
  placeAll(poleMesh, poles, true);
  poles.forEach((p, i) => occluders.add(poleMesh, i, p, 0.3, L.poleHeight + 0.4));
  placeAll(unitBox(scene, "buntingString", L.string), strings);
  L.flagColors.forEach((c, i) => placeAll(flag(scene, `buntingFlag${i}`, c), flags[i]!));
}

/** 家の壁にかける垂れ幕（正面の左か右。数は決まった乱数で選ぶ） */
function createBanners(scene: Scene, terrain: Terrain, tier: number): void {
  const rnd = seededRandom(31);
  const lists: Placement[][] = L.banner.map(() => []);
  HOUSES.forEach((h, i) => {
    if (rnd() > L.bannerRate * tier || h.floors < 2) return;
    const { top } = houseGround(h, terrain);
    const side = rnd() < 0.5 ? -1 : 1;
    const p = at(h, top + 0.4, side * (h.w / 2 - 1.6), h.h - L.bannerH / 2 - 0.6, h.d / 2 + 0.1, L.bannerW, L.bannerH, 0.05);
    lists[i % L.banner.length]!.push(p);
  });
  L.banner.forEach((c, i) => placeAll(unitBox(scene, `houseBanner${i}`, c), lists[i]!));
}
