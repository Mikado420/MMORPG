import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import {
  type SightLook,
  TOWER_CORE_RADIUS,
  TOWER_HEIGHT,
  TOWER_RAMP_INNER,
  TOWER_RAMP_OUTER,
  TOWER_RAMP_START,
  TOWER_RAMP_SWEEP,
  TOWER_TOP_DIST,
  TOWER_TOP_RADIUS,
  towerRampRise,
} from "@mmorpg/shared";
import { Parts } from "../town/parts";

// 草原の新しい場所（H8）の形：崩れた見張り塔・古い石の環（石柱・石碑・地下への階段）。足元が原点

const STONE = ["#8A867A", "#7A766C", "#9A968A", "#6E6A60"] as const;
const MOSS = "#5E7A48";
const RUNE = "#7FE8E0";

/** 見張り塔：石の胴に、外側をぐるっと登る石の坂。頂上は崩れた胸壁 */
function buildTower(p: Parts, glow: Parts): void {
  // 胴（上が欠けている）
  p.cyl(STONE[0], TOWER_CORE_RADIUS * 1.8, TOWER_CORE_RADIUS * 2.1, TOWER_HEIGHT + 0.8, 0, (TOWER_HEIGHT + 0.8) / 2 - 0.5, 0, 14);
  p.cyl(STONE[3], TOWER_CORE_RADIUS * 2.25, TOWER_CORE_RADIUS * 2.4, 1.2, 0, 0.1, 0, 14);
  for (let i = 0; i < 9; i++) {
    if (i === 3 || i === 4 || i === 8) continue;
    const a = (i / 9) * Math.PI * 2;
    const h = 0.8 + (i % 3) * 0.35;
    p.box(STONE[i % 3]!, 1.6, h, 1.2, Math.cos(a) * (TOWER_CORE_RADIUS - 0.4), TOWER_HEIGHT + 0.3 + h / 2, Math.sin(a) * (TOWER_CORE_RADIUS - 0.4), -a);
  }
  // 窓（暗がり）
  for (const [a, y] of [[0.6, 5], [2.4, 7], [4.4, 3.4]] as const) p.box("#1A1814", 0.9, 1.5, 0.5, Math.cos(a) * TOWER_CORE_RADIUS, y, Math.sin(a) * TOWER_CORE_RADIUS, -a);
  // 外側の坂（地面から固めた石の道。登るほど高い）
  const stepDeg = 4;
  const mid = (TOWER_RAMP_INNER + TOWER_RAMP_OUTER) / 2;
  const width = TOWER_RAMP_OUTER - TOWER_RAMP_INNER;
  for (let deg = 0; deg < (TOWER_RAMP_SWEEP * 180) / Math.PI; deg += stepDeg) {
    const phi = ((deg + stepDeg / 2) * Math.PI) / 180;
    const a = TOWER_RAMP_START + phi;
    const rise = towerRampRise(phi);
    const arc = ((stepDeg * Math.PI) / 180) * mid * 1.08;
    p.box(STONE[Math.floor(deg / stepDeg) % 4]!, width, rise + 0.6, arc, Math.cos(a) * mid, (rise - 0.6) / 2, Math.sin(a) * mid, -a);
    // 外側のふち石（ところどころ欠けている）
    if (Math.floor(deg / stepDeg) % 3 !== 2) p.box(STONE[3]!, 0.35, 0.45, arc, Math.cos(a) * (TOWER_RAMP_OUTER + 0.1), rise + 0.2, Math.sin(a) * (TOWER_RAMP_OUTER + 0.1), -a);
  }
  // 頂上の足場（登り切った所）
  const ta = TOWER_RAMP_START + TOWER_RAMP_SWEEP;
  const tx = Math.cos(ta) * TOWER_TOP_DIST;
  const tz = Math.sin(ta) * TOWER_TOP_DIST;
  p.cyl(STONE[2], TOWER_TOP_RADIUS * 2, TOWER_TOP_RADIUS * 2, TOWER_HEIGHT + 0.6, tx, (TOWER_HEIGHT - 0.6) / 2, tz, 12);
  for (const [dx, dz, h] of [[-1.6, 1.2, 1], [-2.2, -0.2, 0.7], [-1.4, -1.5, 0.9]] as const) p.box(STONE[1], 0.9, h, 0.9, tx + dx, TOWER_HEIGHT + h / 2, tz + dz, 0.3);
  // 苔と、頂上の旗の残り
  p.sphere(MOSS, 2.2, 3.2, 0.3, 3.2, 0.4);
  p.sphere(MOSS, 1.6, -2.5, 0.2, -3.6, 0.4);
  p.cyl("#6B4A2A", 0.12, 0.16, 3, tx - 2.2, TOWER_HEIGHT + 1.5, tz, 5);
  p.box("#B8423A", 1.2, 0.8, 0.06, tx - 2.2, TOWER_HEIGHT + 2.6, tz + 0.65, 0.2);
  glow.sphere("#FFD890", 0.4, tx - 2.2, TOWER_HEIGHT + 3.1, tz);
}

/** 石の環の土台：丸い石畳と、まわりの小さな立ち石 */
function buildRing(p: Parts): void {
  p.cyl("#9A9488", 15, 15, 0.16, 0, 0.04, 0, 20);
  p.cyl("#7A766C", 9, 9, 0.2, 0, 0.1, 0, 20);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const h = 0.4 + (i % 4) * 0.12;
    p.box(STONE[i % 4]!, 0.7, h, 0.5, Math.cos(a) * 7.2, h / 2, Math.sin(a) * 7.2, -a);
  }
  for (let i = 0; i < 6; i++) p.sphere(MOSS, 1.3, Math.cos(i * 1.1) * 7.8, 0.15, Math.sin(i * 1.1) * 7.8, 0.3);
}

/** 石柱：苔むした石の柱に、青白い文字の帯 */
function buildPillar(p: Parts, glow: Parts): void {
  p.box(STONE[3], 1.8, 0.5, 1.8, 0, 0.25, 0);
  p.box(STONE[0], 1.1, 4.4, 1.1, 0, 2.7, 0);
  p.box(STONE[2], 1.35, 0.35, 1.35, 0, 5.05, 0);
  p.sphere(MOSS, 1.3, 0.3, 0.4, 0.4, 0.4);
  for (const [dx, dz] of [[0, 0.57], [0, -0.57]] as const) glow.box(RUNE, 0.5, 2.2, 0.06, dx, 3, dz);
}

/** 石碑：文の刻まれた、少し傾いた石板 */
function buildTablet(p: Parts, glow: Parts): void {
  p.box(STONE[3], 1.8, 0.35, 0.9, 0, 0.18, 0);
  p.box(STONE[2], 1.4, 2, 0.35, 0, 1.35, 0, 0, 0.04);
  for (let i = 0; i < 4; i++) glow.box(RUNE, 0.9 - (i % 2) * 0.25, 0.07, 0.04, 0, 0.7 + i * 0.4, 0.2);
}

/** 草原の新しい場所の見どころなら部品を足して true（ほかは false） */
export function buildPlainsSight(look: SightLook, p: Parts, glow: Parts): boolean {
  switch (look) {
    case "tower":
      buildTower(p, glow);
      return true;
    case "ring":
      buildRing(p);
      return true;
    case "pillar":
      buildPillar(p, glow);
      return true;
    case "tablet":
      buildTablet(p, glow);
      return true;
    default:
      return false;
  }
}

/**
 * 石の環の真ん中：解くまでは石の蓋が閉じている。解くと蓋がずれて、地下への階段（暗い穴と段）が現れ、
 * そこにある宝箱が見えるようになる（見た目だけ。取れるかは server が決める）
 */
export class RingVault {
  private slab: Mesh;
  private pit: Mesh;

  constructor(scene: Scene, x: number, y: number, z: number) {
    const lid = new Parts(scene);
    lid.cyl(STONE[2], 3.8, 4, 0.34, 0, 0.2, 0, 16);
    lid.cyl(STONE[3], 2.4, 2.6, 0.12, 0, 0.42, 0, 16);
    this.slab = lid.build("ringSlab");
    this.slab.position.set(x, y, z);
    this.slab.isPickable = false;
    const pit = new Parts(scene);
    pit.box("#0A0908", 4.2, 0.1, 4.2, 0, 0.06, 0);
    // 下りていく段（奥ほど暗い）
    const shades = ["#8A867A", "#6E6A60", "#4E4B44", "#34322E"];
    shades.forEach((c, i) => pit.box(c, 4.2, 0.08, 0.6, 0, 0.14 + i * 0.01, 1.65 - i * 0.75));
    for (const s of [-1, 1]) pit.box(STONE[3], 0.4, 0.5, 4.6, s * 2.3, 0.25, 0);
    pit.box(STONE[3], 4.2, 0.5, 0.4, 0, 0.25, -2.3);
    this.pit = pit.build("ringPit");
    this.pit.position.set(x, y, z);
    this.pit.isPickable = false;
    this.setOpen(false);
  }

  setOpen(open: boolean): void {
    this.slab.setEnabled(!open);
    this.pit.setEnabled(open);
  }
}

