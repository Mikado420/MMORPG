import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { HEIGHTMAP_CELL_M, LAKE_LEVEL, SEA_LEVEL, colToWorld, rowToWorld } from "@mmorpg/shared";
import { DRAGON_BONES as D, LAKE_SPIRE, LM_COLORS as C, ROCK_ARCH, SEA_STACKS, STONE_RING as R, SUNKEN_PILLARS } from "./landmarkConfig";
import { type LandmarkBatch, arc } from "./landmarkKit";

/** 古竜の骨：丘に半分埋もれた巨大な背骨とあばら骨、頭の骨 */
export function addDragonBones(b: LandmarkBatch): void {
  const x0 = colToWorld(D.from[0]);
  const x1 = x0 + (D.to[0] - D.from[0]) * HEIGHTMAP_CELL_M * D.scale;
  const z = rowToWorld(D.from[1]);
  const g = b.ground(D.from);
  const spine = CreateCylinder("bone-spine", { height: x1 - x0, diameter: 2.4, tessellation: 6 }, b.scene);
  spine.rotation.z = Math.PI / 2;
  spine.position.set((x0 + x1) / 2, g + D.ribRadius, z);
  b.add(spine, C.bone);
  for (let k = 0; k < D.ribs; k++) {
    const x = x0 + ((x1 - x0) * (k + 0.5)) / D.ribs;
    const r = D.ribRadius * (1 - 0.25 * Math.abs(k - D.ribs / 2) / (D.ribs / 2));
    // あばら骨：背骨の高さから両側へ、地面へ向かって曲がる
    b.tube(`bone-rib${k}`, arc(-Math.PI / 2, Math.PI / 2, 10, (a) => new Vector3(x, g + D.ribRadius * Math.cos(a) - 0.5, z + Math.sin(a) * r)), 0.9, C.bone);
  }
  const skull = CreateBox("bone-skull", { width: D.skull, height: D.skull * 0.55, depth: D.skull * 0.7 }, b.scene);
  skull.position.set(x1 + D.skull * 0.6, g + D.ribRadius - 2, z);
  b.add(skull, C.bone);
  const jaw = CreateCylinder("bone-snout", { height: D.skull * 0.9, diameterTop: 1, diameterBottom: D.skull * 0.5, tessellation: 5 }, b.scene);
  jaw.rotation.z = -Math.PI / 2;
  jaw.position.set(x1 + D.skull * 1.5, g + D.ribRadius - 3, z);
  b.add(jaw, C.bone);
}

/** 環状列石：古い石が輪になって並び、中心に小さな光る石 */
export function addStoneRing(b: LandmarkBatch): void {
  const cx = colToWorld(R.cell[0]);
  const cz = rowToWorld(R.cell[1]);
  const g = b.ground(R.cell);
  for (let k = 0; k < R.stones; k++) {
    const t = (k / R.stones) * Math.PI * 2;
    const m = CreateBox(`ring${k}`, { width: 1.8, height: R.height * (0.8 + 0.2 * ((k * 5) % 3)), depth: 1.1 }, b.scene);
    m.position.set(cx + Math.cos(t) * R.radius, g + R.height / 2 - 0.5, cz + Math.sin(t) * R.radius);
    m.rotation.y = -t;
    b.add(m, C.stone);
  }
  const core = CreateSphere("ring-core", { diameter: 2.4, segments: 4 }, b.scene);
  core.position.set(cx, g + 1.6, cz);
  b.add(core, C.stoneGlow, true);
}

/** 湖の遺跡の尖塔（小島の上）と、水面から顔を出す沈んだ柱 */
export function addLakeRuins(b: LandmarkBatch): void {
  const x = colToWorld(LAKE_SPIRE.cell[0]);
  const z = rowToWorld(LAKE_SPIRE.cell[1]);
  const y = LAKE_LEVEL;
  const island = CreateCylinder("spire-island", { height: 5, diameterTop: LAKE_SPIRE.islandRadius * 1.6, diameterBottom: LAKE_SPIRE.islandRadius * 2.2, tessellation: 9 }, b.scene);
  island.position.set(x, y - 0.4, z);
  b.add(island, C.ruinLight);
  const base = CreateCylinder("spire-base", { height: 9, diameter: 13, tessellation: 8 }, b.scene);
  base.position.set(x, y + 4.5, z);
  b.add(base, C.ruin);
  const h = LAKE_SPIRE.height;
  const shaft = CreateCylinder("spire-shaft", { height: h * 0.6, diameterTop: 4.2, diameterBottom: 7, tessellation: 8 }, b.scene);
  shaft.position.set(x, y + 9 + h * 0.3, z);
  b.add(shaft, C.ruinLight);
  const tip = CreateCylinder("spire-tip", { height: h * 0.4, diameterTop: 0, diameterBottom: 5.2, tessellation: 8 }, b.scene);
  tip.position.set(x, y + 9 + h * 0.6 + h * 0.2, z);
  b.add(tip, C.ruin);
  // 欠けた壁
  [-1, 1].forEach((s, i) => {
    const wall = CreateBox(`spire-wall${i}`, { width: 9, height: 7 - i * 2, depth: 1.6 }, b.scene);
    wall.position.set(x + s * 11, y + 3, z + 4);
    wall.rotation.y = s * 0.5;
    b.add(wall, C.ruin);
  });
  SUNKEN_PILLARS.forEach((cell, i) => {
    const p = CreateCylinder(`pillar${i}`, { height: 9, diameterTop: 2.4, diameterBottom: 3.2, tessellation: 7 }, b.scene);
    p.position.set(colToWorld(cell[0]), LAKE_LEVEL + 1.2 + (i % 2) * 1.5, rowToWorld(cell[1]));
    p.rotation.z = (i - 1.5) * 0.05;
    b.add(p, C.pillar);
  });
}

/** 海の岩柱と、西の入り江の岩のアーチ */
export function addSeaRocks(b: LandmarkBatch): void {
  SEA_STACKS.forEach((cell, i) => {
    const h = 30 + (i % 3) * 6;
    const m = CreateCylinder(`stack${i}`, { height: h, diameterBottom: 15, diameterTop: 8 + (i % 2) * 3, tessellation: 7 }, b.scene);
    m.position.set(colToWorld(cell[0]), Math.max(b.ground(cell), SEA_LEVEL) + h / 2 - 5, rowToWorld(cell[1]));
    b.add(m, C.sea);
  });
  const x = colToWorld(ROCK_ARCH.cell[0]);
  const z = rowToWorld(ROCK_ARCH.cell[1]);
  const y = Math.max(b.ground(ROCK_ARCH.cell), SEA_LEVEL);
  const half = ROCK_ARCH.span / 2;
  for (const s of [-1, 1]) {
    const leg = CreateCylinder(`arch-leg${s}`, { height: ROCK_ARCH.height, diameterBottom: 10, diameterTop: 7, tessellation: 7 }, b.scene);
    leg.position.set(x, y + ROCK_ARCH.height / 2 - 4, z + s * half);
    b.add(leg, C.sea);
  }
  b.tube("arch-top", arc(0, Math.PI, 10, (a) => new Vector3(x, y + ROCK_ARCH.height - 6 + Math.sin(a) * 8, z + Math.cos(a) * half)), 3.6, C.sea);
}
