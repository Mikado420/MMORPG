import type { Scene } from "@babylonjs/core/scene";
import { CAPITAL_X, CAPITAL_Z, CASTLE, TRIUMPH_ARCH } from "@mmorpg/shared";
import type { Terrain } from "../terrain/terrain";
import { CAPITAL_LOOK as C } from "../town/capitalConfig";
import { Parts } from "../town/parts";

// 王都の北の凱旋門と、丘の頂上の城。どちらも1つにまとめて1回で描く（当たり判定は shared の capitalCollision.ts）

/** この国の紋章：左右対称の盾と、両側に広げた翼。z は貼る面（+ なら北向きの面） */
function crest(p: Parts, y: number, z: number): void {
  const d = Math.sign(z) * 0.25;
  p.box(C.crestGold, 3.8, 3.8, 0.3, 0, y + 0.1, z);
  p.box(C.crestShield, 3.2, 3.2, 0.3, 0, y + 0.2, z + d);
  p.box(C.crestShield, 2.3, 2.3, 0.3, 0, y - 1.3, z + d, 0, Math.PI / 4);
  // 盾の図柄：金のひし形と、その下の2本の波（風の国のしるし）
  p.box(C.crestGold, 1.3, 1.3, 0.3, 0, y + 0.7, z + d * 2, 0, Math.PI / 4);
  for (const wy of [-0.5, -1.1]) p.box(C.crestGold, 1.9 + wy, 0.3, 0.3, 0, y + wy, z + d * 2);
  p.sphere(C.crestGold, 1.1, 0, y + 2.6, z);
  // 翼：3枚の羽を、外へ向かって少しずつ下げて並べる
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      p.box(C.crestWing, 3.4 - i * 0.6, 0.7, 0.3, s * (3.6 + i * 0.4), y + 1.2 - i * 0.9, z, 0, s * (0.35 + i * 0.25));
    }
  }
}

/** 北の凱旋門：左右の太い柱、上を丸めた通り道、上の段と真ん中の塔、紋章 */
export function createTriumphArch(scene: Scene, terrain: Terrain): void {
  const a = TRIUMPH_ARCH;
  const x = CAPITAL_X + a.dx;
  const z = CAPITAL_Z + a.dz;
  const ground = Math.max(terrain.standHeight(x, z - a.depth / 2), terrain.standHeight(x, z + a.depth / 2));
  const p = new Parts(scene);
  const H = C.archHeight;
  const W = a.passage + a.pier * 2;
  const pierX = a.passage / 2 + a.pier / 2;
  for (const s of [-1, 1]) {
    // 柱（地面の下まで伸ばす）と、前後の付け柱
    p.box(C.archStone, a.pier, H + 6, a.depth, s * pierX, (H - 6) / 2, 0);
    for (const fz of [-1, 1]) {
      for (const px of [a.passage / 2 + 1.2, a.passage / 2 + a.pier - 1.2]) p.cyl(C.archShade, 1.3, 1.5, C.archOpening + 2, s * px, (C.archOpening + 2) / 2, fz * (a.depth / 2 + 0.4), 8);
    }
    // 通り道の上の角を斜めに落として、アーチの形にする
    p.box(C.archStone, 4.2, 4.2, a.depth, s * (a.passage / 2), C.archOpening, 0, 0, Math.PI / 4);
    // 両端の小さな塔
    p.cyl(C.archStone, 3.4, 3.4, 7, s * (W / 2 - 1.5), H + 3.5, 0, 10);
    p.cyl(C.towerRoof, 0, 4.4, 4, s * (W / 2 - 1.5), H + 9, 0, 10);
  }
  // 通り道の上の石と、上の段・軒
  p.box(C.archStone, a.passage, H - C.archOpening, a.depth, 0, (H + C.archOpening) / 2, 0);
  p.box(C.archShade, W + 1.6, 1.2, a.depth + 1.6, 0, H + 0.6, 0);
  p.box(C.archShade, W + 0.8, 1.2, a.depth + 0.8, 0, C.archOpening + 2.6, 0);
  p.box(C.archStone, W - 8, 4, a.depth - 1.5, 0, H + 3.2, 0);
  // 真ん中の塔
  p.box(C.archStone, 8, C.archTowerHeight, 7, 0, H + 5 + C.archTowerHeight / 2, 0);
  p.roof(C.towerRoof, 8, 7, 7, H + 5 + C.archTowerHeight, 1.6);
  for (const fz of [-1, 1]) p.box(C.crestGold, 2.4, 3.6, 0.3, 0, H + 5 + C.archTowerHeight * 0.6, fz * 3.6);
  // 紋章（北の面と南の面）
  for (const fz of [-1, 1]) crest(p, C.archOpening + 6.4, fz * (a.depth / 2 + 0.2));
  const mesh = p.build("triumphArch");
  mesh.position.set(x, ground, z);
  mesh.freezeWorldMatrix();
}

/** 丘の頂上の城：石垣の土台・本館・四隅の塔・高い天守と脇の塔。正面は北（広場の側） */
export function createCastle(scene: Scene, terrain: Terrain): void {
  const x = CAPITAL_X + CASTLE.dx;
  const z = CAPITAL_Z + CASTLE.dz;
  const ground = terrain.standHeight(x, z + CASTLE.d / 2);
  const p = new Parts(scene);
  const H = C.castleHeight;
  const w = CASTLE.w - 8;
  const d = CASTLE.d - 6;
  // 土台（丘の崖の下まで伸ばす）
  p.box(C.castleShade, CASTLE.w + 2, C.castleFoot, CASTLE.d + 2, 0, 0.6 - C.castleFoot / 2, 0);
  p.box(C.castle, w, H, d, 0, H / 2, 0);
  p.box(C.castleShade, w + 1, 1, d + 1, 0, H, 0);
  // 正面の胸壁と、縦長の窓の列
  for (let i = -9; i <= 9; i++) p.box(C.castle, 1.2, 1.4, 1.2, i * 2.1, H + 1.2, d / 2);
  for (const wy of [8, 15]) {
    for (let i = -4; i <= 4; i++) if (i !== 0) p.box(C.castleRoof, 1.3, 3, 0.3, i * 4, wy, d / 2 + 0.1);
  }
  // 正面の門の館
  p.box(C.castle, 12, 15, 4, 0, 7.5, d / 2 + 2);
  p.box(C.castleShade, 5, 7, 0.3, 0, 3.5, d / 2 + 4.1);
  p.box(C.gold, 2.6, 2.6, 0.3, 0, 11, d / 2 + 4.1, 0, Math.PI / 4);
  // 四隅の塔
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = (sx * w) / 2;
      const pz = (sz * d) / 2;
      p.cyl(C.castle, 9, 9.5, H + 12, px, (H + 12) / 2, pz, 12);
      p.cyl(C.castleRoof, 0, 11.5, 12, px, H + 12 + 6, pz, 12);
    }
  }
  // 天守の脇の細い塔
  for (const sx of [-1, 1]) {
    p.cyl(C.castle, 6, 6, C.keepHeight - 14, sx * 10, (C.keepHeight - 14) / 2, -3, 10);
    p.cyl(C.castleRoof, 0, 7.5, 11, sx * 10, C.keepHeight - 14 + 5.5, -3, 10);
  }
  // 高い天守（遠くの草原からも見える）と金の飾り・旗
  const K = C.keepHeight;
  p.cyl(C.castle, 13, 14, K, 0, K / 2, -2, 14);
  p.cyl(C.castleShade, 15, 15, 1.2, 0, K * 0.6, -2, 14);
  p.cyl(C.castleShade, 15.5, 15.5, 1.2, 0, K, -2, 14);
  for (const wy of [K * 0.7, K * 0.85]) p.box(C.castleRoof, 1.4, 3.2, 0.3, 0, wy, 4.8);
  p.cyl(C.castleRoof, 0, 17, 18, 0, K + 9.6, -2, 14);
  p.sphere(C.gold, 2.2, 0, K + 19.4, -2);
  p.cyl(C.gold, 0.3, 0.3, 7, 0, K + 23, -2, 6);
  p.box(C.crestShield, 4.4, 2.6, 0.15, 2.2, K + 25.2, -2);
  const mesh = p.build("castle");
  mesh.position.set(x, ground, z);
  mesh.freezeWorldMatrix();
}
