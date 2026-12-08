import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { colToWorld, rowToWorld } from "@mmorpg/shared";
import { ANCIENT_TREE as T, CRYSTAL, CRYSTALS, FLOATING, FLOATING_ROCKS, LANDMARK_NIGHT, LM_COLORS as C, WATERFALL as W } from "./landmarkConfig";
import { type LandmarkBatch, arc } from "./landmarkKit";

/** 古樹：太い幹と、光をまとう大きな葉の塊。大陸のどこからでも見える */
export function addAncientTree(b: LandmarkBatch): void {
  const x = colToWorld(T.cell[0]);
  const z = rowToWorld(T.cell[1]);
  const g = b.ground(T.cell);
  b.hill("tree-hill", x, z, g, T.hillRadius, T.hillDepth);
  const trunk = CreateCylinder("tree-trunk", { height: T.trunkHeight, diameterBottom: T.trunkBottom, diameterTop: T.trunkTop, tessellation: 8 }, b.scene);
  trunk.position.set(x, g + T.trunkHeight / 2 - 4, z);
  b.add(trunk, C.trunk);
  const roots = CreateCylinder("tree-roots", { height: 14, diameterBottom: T.trunkBottom * 2.4, diameterTop: T.trunkBottom * 0.9, tessellation: 8 }, b.scene);
  roots.position.set(x, g + 3, z);
  b.add(roots, C.trunk);

  // 葉：大きな塊を上下左右に重ねる。色は少しずつ変える
  const top = g + T.trunkHeight + T.crownLift - 30;
  const blobs: [number, number, number, number][] = [
    [0, 0, 0, 1],
    [-0.42, -0.16, 0.12, 0.62],
    [0.4, -0.2, -0.1, 0.66],
    [0.08, 0.34, 0.06, 0.58],
    [-0.1, -0.3, 0.38, 0.5],
    [0.18, -0.12, -0.4, 0.52],
  ];
  blobs.forEach(([dx, dy, dz, s], i) => {
    const m = CreateSphere(`tree-crown${i}`, { diameter: T.crownDiameter * s, segments: 5 }, b.scene);
    m.scaling.y = 0.78;
    m.position.set(x + dx * T.crownDiameter, top + dy * T.crownDiameter * 0.6, z + dz * T.crownDiameter);
    b.add(m, C.crown[i % C.crown.length]!, true);
  });
  // 光の粒（枝葉がうっすら光をまとう）
  for (let i = 0; i < T.motes; i++) {
    const a = (i / T.motes) * Math.PI * 2 * 2.3;
    const r = T.crownDiameter * (0.55 + 0.25 * ((i * 7) % 5) / 5);
    const m = CreateSphere(`tree-mote${i}`, { diameter: 3.2, segments: 3 }, b.scene);
    m.position.set(x + Math.cos(a) * r, top + ((i * 13) % 9) * 6 - 20, z + Math.sin(a) * r);
    b.add(m, C.mote, true);
  }
}

/** 大滝と虹：渓谷の北端から白い水が落ち、足元に水煙と虹がかかる。南（王都の側）から見える向き */
export function addWaterfall(b: LandmarkBatch): void {
  const x = colToWorld(W.cell[0]);
  const z = rowToWorld(W.cell[1]);
  const g = b.ground(W.cell);
  const base = g - 2;
  b.hill("fall-hill", x, z, g, W.hillRadius, W.hillDepth);
  const fall = CreateBox("fall", { width: W.width, height: W.height, depth: 2.4 }, b.scene);
  fall.position.set(x, base + W.height / 2 + 6, z - 3);
  b.add(fall, C.fall, true);
  const mist = CreateSphere("fall-mist", { diameter: W.width * 2.4, segments: 4 }, b.scene);
  mist.scaling.y = 0.45;
  mist.position.set(x, base + 4, z - 6);
  b.add(mist, C.mist, true);
  // 虹：滝の足元から南へ向かう半円（空に向かって立つ）
  C.rainbow.forEach((color, k) => {
    const r = W.rainbowRadius - k * W.rainbowGap;
    const path = arc(0, Math.PI, 14, (a) => new Vector3(x + Math.cos(a) * r, base + 6 + Math.sin(a) * r * 0.9, z - 12));
    b.tube(`rainbow${k}`, path, W.rainbowThickness, color, "rainbow");
  });
}

/** 浮遊岩：草の生えた岩の塊が宙に浮かぶ。下は大小いくつかの岩の房がぶら下がり、上は丸い草の丘と木立（ただの三角形に見えないように） */
export function addFloatingRocks(b: LandmarkBatch): void {
  FLOATING_ROCKS.forEach(([col, row, size], i) => {
    const r = size * FLOATING.radiusPerSize;
    const x = colToWorld(col);
    const z = rowToWorld(row);
    const y = b.ground([col, row]) + FLOATING.hover + size * FLOATING.hoverPerSize;
    // 岩の本体（横に広く、下へ丸くすぼむ）
    const body = CreateCylinder(`float-body${i}`, { height: r * 0.9, diameterTop: r * 2, diameterBottom: r * 0.9, tessellation: 9 }, b.scene);
    body.position.set(x, y - r * 0.45, z);
    b.add(body, C.rock);
    // 下にぶら下がる岩の房（とがった岩を数本、向きと長さを変えて）
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + i;
      const len = r * (0.7 + 0.35 * ((k + i) % 3));
      const hang = CreateCylinder(`float-hang${i}-${k}`, { height: len, diameterTop: r * 0.7, diameterBottom: 0, tessellation: 6 }, b.scene);
      hang.position.set(x + Math.cos(a) * r * 0.45, y - r * 0.9 - len / 2 + r * 0.15, z + Math.sin(a) * r * 0.45);
      b.add(hang, C.rockDark);
    }
    // 上は、丸く盛り上がる草の丘と、木立
    const grass = CreateSphere(`float-grass${i}`, { diameter: r * 2.1, segments: 5 }, b.scene);
    grass.scaling.y = 0.28;
    grass.position.set(x, y + 0.1, z);
    b.add(grass, C.rockGrass);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + i * 1.7;
      const tree = CreateSphere(`float-tree${i}-${k}`, { diameter: r * 0.45, segments: 4 }, b.scene);
      tree.scaling.y = 1.2;
      tree.position.set(x + Math.cos(a) * r * 0.45, y + r * 0.2, z + Math.sin(a) * r * 0.45);
      b.add(tree, C.rockTree);
    }
  });
}

/** 魔晶：青く光る結晶の柱の束 */
export function addCrystals(b: LandmarkBatch): void {
  CRYSTALS.forEach(([col, row, s], i) => {
    const x = colToWorld(col);
    const z = rowToWorld(row);
    const g = b.ground([col, row]);
    b.halo.addSoftDisc(x, g + 0.4, z, CRYSTAL.height * s * LANDMARK_NIGHT.haloRadiusPerSize, LANDMARK_NIGHT.haloColor);
    [
      [0, 0, 1],
      [-4.2, 1.5, 0.62],
      [3.6, -1.8, 0.48],
    ].forEach(([dx, dz, k], j) => {
      const h = CRYSTAL.height * s * k!;
      const m = CreateCylinder(`crystal${i}-${j}`, { height: h, diameterTop: 0, diameterBottom: CRYSTAL.thickness * s * (0.6 + k!), tessellation: 6 }, b.scene);
      m.position.set(x + dx! * s, g + h / 2 - 1, z + dz! * s);
      m.rotation.z = (j - 1) * 0.12;
      b.add(m, C.crystal[j % C.crystal.length]!, "crystal");
    });
  });
}
