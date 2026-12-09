import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { POIS, type ItemId, type PoiDef, type SightLook } from "@mmorpg/shared";
import type { Terrain } from "../terrain/terrain";
import { buildForestSight } from "../forest/forestSights";
import { buildSanctuarySight } from "../sanctuary/sanctuarySights";
import { RingVault, buildPlainsSight } from "./plainsSights";
import { FAIRY_RING_LOOK } from "../lake/lakeConfig";
import { Parts } from "../town/parts";

/** 採れるもののおおまかな色（採取地の見た目） */
const ITEM_COLOR: Partial<Record<ItemId, string>> = {
  herb: "#4FAE5A",
  glow_moss: "#5FD8D0",
  orchard_fruit: "#E05A3A",
  tide_shell: "#F2D8E0",
  iron_ore: "#8A5A4A",
  rock_salt: "#E8ECF0",
};

/** 見どころ1つぶんの部品（足元が原点）。glow は自分で光る部品。森の見どころは forestSights.ts */
function buildSight(look: SightLook, p: Parts, glow: Parts): void {
  if (buildForestSight(look, p, glow)) return;
  if (buildSanctuarySight(look, p, glow)) return;
  if (buildPlainsSight(look, p, glow)) return;
  switch (look) {
    case "wreck":
      p.box("#5A4030", 9, 2.2, 3.2, 0, 1.4, 0, 0.5, 0.25);
      p.box("#4A3326", 7, 1.6, 2.6, 1.5, 0.9, 1.2, 0.3, -0.2);
      p.cyl("#3A2A20", 0.35, 0.45, 8, -1, 4.2, 0, 6).rotation.z = 0.35;
      p.box("#B8AE96", 3.2, 2.6, 0.12, -2.2, 6.2, 0.1, 0.3, 0.35);
      break;
    case "hut":
      p.box("#8A6A48", 5, 2.6, 4, 0, 1.3, 0);
      p.roof("#5A4A3A", 5, 4, 1.8, 2.6, 1);
      p.box("#3A2A22", 0.9, 1.7, 0.1, 0, 0.85, 2.02);
      p.box("#B8A070", 3, 0.15, 6, 5, 0.1, 0.5); // 桟橋
      p.cyl("#6B4A2A", 0.2, 0.2, 1.4, 6.3, 0.6, 3.2, 5);
      break;
    case "ranch":
      for (let i = 0; i < 5; i++) {
        p.box("#8A6A48", 0.15, 1.1, 0.15, -6 + i * 3, 0.55, -4);
        p.box("#8A6A48", 0.15, 1.1, 0.15, -6 + i * 3, 0.55, 4);
        if (i < 4) {
          p.box("#A07A52", 3, 0.12, 0.1, -4.5 + i * 3, 0.85, -4);
          p.box("#A07A52", 3, 0.12, 0.1, -4.5 + i * 3, 0.85, 4);
        }
      }
      for (const [x, z] of [[-2, -1], [1.5, 1], [3, -2]] as const) {
        p.sphere("#F4F2EA", 1.1, x, 0.7, z, 0.8);
        p.sphere("#3A3A3A", 0.4, x + 0.55, 0.85, z);
      }
      break;
    case "lighthouse":
      p.cyl("#F2EEE4", 2.2, 4, 12, 0, 6, 0, 10);
      p.cyl("#C84A3A", 2.3, 2.3, 1.6, 0, 9, 0, 10);
      p.cyl("#3A3A44", 3.2, 2.6, 1.2, 0, 12.6, 0, 10);
      glow.sphere("#FFF2A0", 1.8, 0, 13.6, 0);
      p.cyl("#C84A3A", 0, 3.4, 1.8, 0, 15.3, 0, 10);
      break;
    case "ledge":
      p.sphere("#7A7468", 6, 0, 1.6, 0, 0.5);
      p.sphere("#8A8478", 4, 2.8, 1.2, 1, 0.55);
      for (const [x, z] of [[-1, 0.5], [0.5, -1], [1.8, 0.6]] as const) {
        p.sphere("#F4F4F4", 0.5, x, 3.2, z, 0.8);
        p.box("#F4F4F4", 1, 0.06, 0.28, x, 3.6, z, 0.4, 0.2);
      }
      break;
    case "seacave":
      p.box("#5A5650", 3, 6, 3, -3.2, 3, 0);
      p.box("#5A5650", 3, 6, 3, 3.2, 3, 0);
      p.box("#6A665E", 9.4, 2.4, 3.2, 0, 6.6, 0);
      p.box("#1A1A20", 3.4, 4.6, 0.2, 0, 2.3, -1.2);
      break;
    case "statue":
      p.cyl("#9A968C", 2.4, 3, 0.8, 0, 0.4, 0, 8);
      p.cyl("#B4B0A4", 1, 1.5, 3.2, 0, 2.4, 0, 8);
      p.sphere("#B4B0A4", 1.1, 0, 4.4, 0);
      p.box("#A09C90", 2.6, 0.3, 0.7, 0, 3.4, 0, 0, 0.1); // 広げた腕
      p.cyl("#6A8A5A", 0.9, 1.5, 0.6, 0.4, 0.6, 0.9, 6); // 苔
      glow.sphere("#BFE8FF", 0.5, 0, 5.4, 0);
      break;
    case "rest":
      p.cyl("#8A7458", 0, 5, 3.2, -4, 1.6, 1.5, 6); // 天幕
      p.box("#6B4A2A", 2.2, 0.35, 0.35, 0.6, 0.2, 0.2, 0.3);
      p.box("#6B4A2A", 2.2, 0.35, 0.35, 0.6, 0.2, 0.2, -0.5);
      glow.cyl("#FFB347", 0, 0.9, 1.2, 0.6, 0.9, 0.2, 5);
      p.box("#8A6A48", 1.6, 1, 1.2, 3.5, 0.5, 1.5, 0.4); // 荷箱
      p.box("#C8A050", 1.7, 0.2, 1.3, 3.5, 1.05, 1.5, 0.4);
      break;
    case "shrine":
      p.box("#6A665E", 0.6, 4, 0.6, -1.4, 2, 0);
      p.box("#6A665E", 0.6, 4, 0.6, 1.4, 2, 0);
      p.box("#B8423A", 4.2, 0.5, 0.8, 0, 4.2, 0);
      p.box("#6A665E", 3.4, 0.35, 0.6, 0, 3.4, 0);
      p.box("#9A968C", 1.2, 1.1, 1.2, 0, 0.55, 0);
      glow.sphere("#BFE8FF", 0.45, 0, 1.4, 0);
      break;
    case "fairy":
      // インプの石の輪：古い立ち石が輪になって並び、輪の中に赤紫の光の粒が浮かぶ（今は見た目だけ）
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const r = 3.4 + (i % 2) * 0.3;
        const h = 1.2 + (i % 3) * 0.45;
        const w = 0.7 + (i % 2) * 0.2;
        p.box(i % 2 ? FAIRY_RING_LOOK.cap : FAIRY_RING_LOOK.stem, w, h, 0.45, Math.cos(a) * r, h / 2, Math.sin(a) * r, 0, ((i % 4) - 1.5) * 0.06 - a);
        glow.sphere(FAIRY_RING_LOOK.capGlow, 0.22, Math.cos(a) * r * 0.93, h * 0.55, Math.sin(a) * r * 0.93, 0.4);
      }
      for (const [x, y, z] of [[0.6, 1.2, -0.4], [-1, 1.8, 0.5], [0.3, 2.4, 1.1], [-0.4, 0.9, -1.2], [1.4, 1.6, 0.6]] as const) {
        glow.sphere(FAIRY_RING_LOOK.light, 0.16, x, y, z);
      }
      break;
    case "grave":
      // 古い墓所：傾いた墓石と十字の墓標、崩れた柵、枯れ木。墓石の根元に青白い鬼火
      for (const [x, z, w, h, r] of [[-3, 0, 0.9, 1.3, 0.12], [-0.8, -1.6, 0.8, 1.1, -0.18], [1.8, 0.4, 1, 1.5, 0.08], [3.6, -1.4, 0.8, 0.9, 0.3], [0.6, 2.4, 0.9, 1.2, -0.1]] as const) {
        p.box("#8A8A86", w, h, 0.28, x, h / 2, z, r * 0.5, r);
        p.sphere("#8A8A86", w * 0.95, x, h, z, 0.45).rotation.z = r;
      }
      p.box("#6A5A48", 0.16, 1.8, 0.16, 5.2, 0.9, 1.4, 0, 0.1);
      p.box("#6A5A48", 1.1, 0.16, 0.16, 5.2, 1.3, 1.4, 0, 0.1);
      for (let i = 0; i < 7; i++) {
        if (i === 3 || i === 4) continue;
        p.box("#5A4A38", 0.2, 1.4 - (i % 3) * 0.25, 0.2, -6 + i * 2, 0.6, -4.4, 0, (i % 2 ? 0.2 : -0.15) * (i > 4 ? 2 : 1));
      }
      p.box("#5A4A38", 3.4, 0.14, 0.14, -4, 1, -4.4, 0, 0.05);
      p.box("#5A4A38", 2.2, 0.14, 0.14, 4.4, 0.5, -4.2, 0, 0.5);
      p.cyl("#3A3028", 0.2, 0.5, 4.2, -5, 2.1, 2.6, 5);
      p.cyl("#3A3028", 0.08, 0.2, 2, -4.3, 4.4, 2.6, 4).rotation.z = 0.9;
      p.cyl("#3A3028", 0.08, 0.2, 1.6, -5.7, 3.8, 2.6, 4).rotation.z = -0.8;
      for (const [x, z] of [[-2.2, 0.8], [2.4, -0.8]] as const) glow.sphere("#9AD8FF", 0.3, x, 0.9, z);
      break;
  }
}

/** 採取地・採掘場・釣り場・宝箱の、動かない部分 */
function buildFixed(poi: PoiDef, p: Parts): void {
  if (poi.kind === "mine") {
    p.sphere("#6E6A64", 3.2, 0, 1, 0, 0.7);
    p.sphere("#7E7A74", 2.2, 1.6, 0.7, 0.6, 0.7);
    p.sphere("#5E5A54", 1.8, -1.4, 0.6, 0.9, 0.7);
  } else if (poi.kind === "fish") {
    p.box("#A07A52", 1.6, 0.18, 4.2, 0, 0.5, 1.2); // 小さな足場
    p.cyl("#6B4A2A", 0.25, 0.25, 1.6, -0.7, 0.2, 3, 5);
    p.cyl("#6B4A2A", 0.25, 0.25, 1.6, 0.7, 0.2, 3, 5);
    p.cyl("#6B4A2A", 0.08, 0.1, 3.2, 1, 1.9, 0.2, 5).rotation.x = -0.5; // 釣り竿
    p.sphere("#D8423A", 0.35, 1, 2.6, 2.2);
  } else if (poi.kind === "chest") {
    p.box("#7A4A22", 1.6, 0.9, 1.0, 0, 0.45, 0);
    p.box("#E0B040", 1.7, 0.18, 1.1, 0, 0.55, 0);
    p.box("#E0B040", 0.25, 0.4, 0.12, 0, 0.7, 0.55);
  }
}

/** 採れるものが生えている・転がっている部分（採ったあとの待ち時間のあいだは隠す） */
function buildResource(poi: PoiDef, p: Parts): void {
  const item = poi.yields?.[0]?.item;
  const color = (item && ITEM_COLOR[item]) ?? "#4FAE5A";
  if (poi.kind === "mine") {
    p.box(color, 0.5, 0.9, 0.5, -0.4, 2.1, 0.2, 0.5, 0.2);
    p.box(color, 0.4, 0.7, 0.4, 0.8, 1.7, 0.3, 0.2, -0.3);
    return;
  }
  const spots: Array<[number, number]> = [[0, 0], [1.4, 0.6], [-1.2, 0.9], [0.4, -1.3], [-0.8, -0.9]];
  for (const [x, z] of spots) {
    if (item === "orchard_fruit") {
      p.cyl("#6B4A2A", 0.3, 0.4, 1.6, x * 2, 0.8, z * 2, 5);
      p.sphere("#4A8A3A", 2.2, x * 2, 2.3, z * 2, 0.8);
      p.sphere(color, 0.4, x * 2 + 0.5, 2.2, z * 2 + 0.7);
    } else if (item === "tide_shell") {
      p.sphere(color, 0.6, x, 0.2, z, 0.5);
    } else {
      p.cyl(color, 0, 0.9, 0.9, x, 0.45, z, 5);
      p.cyl(color, 0, 0.6, 0.6, x + 0.3, 0.3, z + 0.3, 5);
    }
  }
}

/** 光る部分（ヒカリゴケ） */
function buildGlow(poi: PoiDef, glow: Parts): void {
  if (poi.yields?.[0]?.item === "glow_moss") for (const [x, z] of [[0.3, 0.2], [-1, 0.7], [1.2, -0.5]] as const) glow.sphere("#7FF0E8", 0.5, x, 0.4, z, 0.6);
}

/**
 * 見どころ・採取地・採掘場・釣り場・宝箱の見た目。
 * 場所ごとに部品をまとめて1つのメッシュにして置く（遠くは描かれない）。
 * 採ったあとの待ち時間のあいだは採れるものを隠し、開けた宝箱はふたを開ける
 */
export class PoiMeshes {
  private resources = new Map<string, Mesh[]>();
  private lids = new Map<string, Mesh>();
  /** 石の環を解くまで見えない宝箱（地下の小部屋）の、宝箱の体とふた */
  private locked: Mesh[] = [];
  private vault: RingVault | null = null;

  constructor(scene: Scene, terrain: Terrain) {
    for (const poi of POIS) {
      const y = terrain.standHeight(poi.x, poi.z);
      const place = (m: Mesh, dy = 0): Mesh => {
        m.position.set(poi.x, y + dy, poi.z);
        m.isPickable = false;
        m.freezeWorldMatrix();
        return m;
      };
      const fixed = new Parts(scene);
      const glow = new Parts(scene);
      if (poi.kind === "sight") buildSight(poi.look!, fixed, glow);
      else buildFixed(poi, fixed);
      buildGlow(poi, glow);
      const body = fixed.count > 0 ? place(fixed.build(`poi-${poi.id}`)) : null;
      if (poi.look === "ring") this.vault = new RingVault(scene, poi.x, y, poi.z);
      if (glow.count > 0) place(glow.build(`poi-glow-${poi.id}`, 0.7));
      if (poi.kind === "gather" || poi.kind === "mine") {
        const res = new Parts(scene);
        buildResource(poi, res);
        this.resources.set(poi.id, [place(res.build(`poi-res-${poi.id}`))]);
      }
      if (poi.kind === "chest") {
        const lid = new Parts(scene);
        lid.box("#8A5A2A", 1.6, 0.3, 1.0, 0, 0, 0);
        const m = lid.build(`poi-lid-${poi.id}`);
        // 後ろのふちを軸にして開く
        m.setPivotPoint(new Vector3(0, 0, -0.5));
        m.position.set(poi.x, y + 1.05, poi.z);
        m.isPickable = false;
        this.lids.set(poi.id, m);
        if (poi.lock && body) this.locked.push(body, m);
      }
    }
  }

  /** 石の環を解いたか。解くまでは、環の真ん中は蓋が閉じていて、地下の宝箱は見えない */
  setRing(solved: boolean): void {
    this.vault?.setOpen(solved);
    for (const m of this.locked) m.setEnabled(solved);
  }

  /** 採れる状態か（採ったあとの待ち時間のあいだは false）。採れないあいだは、採れるものを隠す */
  setReady(id: string, ready: boolean): void {
    for (const m of this.resources.get(id) ?? []) m.setEnabled(ready);
  }

  /** 開けた宝箱は、ふたを開けた形にする */
  setOpened(id: string, opened: boolean): void {
    const lid = this.lids.get(id);
    if (lid) lid.rotation.x = opened ? -1.2 : 0;
  }
}
