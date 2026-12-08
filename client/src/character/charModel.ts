import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { PLAYER_HEIGHT } from "@mmorpg/shared";
import { castShadow } from "../lighting/shadows";
import { Parts } from "../town/parts";
import { BODY, CHAR_COLORS, WEAPON_GEM_TIER, WEAPON_TIER_COLORS } from "./charConfig";

/** 服の形：鎧（剣士）・ローブ（魔道士や神官）・ふつうの服（町の人） */
export type Outfit = "armor" | "robe" | "tunic";

/** キャラの見た目の指定 */
export interface CharLook {
  cloth: string;
  trim: string;
  hair: string;
  outfit: Outfit;
  weapon: "sword" | "staff" | "greatsword" | "daggers" | "bow" | "lyre" | "none";
  /** 武器の段階（0〜5。段階ごとに武器の色を変え、上位には飾りの玉を付ける） */
  weaponTier?: number;
  /** とんがり帽子をかぶるか（魔道士） */
  hat?: boolean;
  /** 肘・膝を分けて曲げるか。false なら腕・脚を1本ずつにまとめて、描く回数を減らす（NPC 用） */
  detailed: boolean;
  /** 胴に付ける飾り（NPC の道具や帽子）。座標は足元が原点 */
  extras?: (p: Parts) => void;
}

/** 動かす関節。回転させて動きを作る（骨の仕組みを使わず、部品ごとに回す） */
export interface Joints {
  /** 体の中心（足元から PLAYER_HEIGHT/2）。転がる・倒れる・全体の傾き */
  body: TransformNode;
  /** 腰。上下の揺れ。胴と脚の付け根 */
  hips: TransformNode;
  torso: TransformNode;
  shoulderL: TransformNode;
  shoulderR: TransformNode;
  elbowL: TransformNode;
  elbowR: TransformNode;
  legL: TransformNode;
  legR: TransformNode;
  kneeL: TransformNode;
  kneeR: TransformNode;
}

/**
 * 人の形のキャラ（頭・胴・腕・脚。ローポリ）。
 * root は体の中心の高さに置く（足元は root.y − halfHeight）。root.rotation.y が向き。
 * 部品は関節ごとに1つのメッシュにまとめる（描く回数を減らすため）
 */
export class CharModel {
  readonly root: Mesh;
  readonly j: Joints;
  private meshes: Mesh[] = [];

  constructor(private scene: Scene, private name: string, look: CharLook, scale = 1) {
    this.root = new Mesh(name, scene);
    this.root.isPickable = false;
    this.root.scaling.setAll(scale);
    const node = (n: string, parent: TransformNode, x: number, y: number): TransformNode => {
      const t = new TransformNode(`${name}-${n}`, scene);
      t.parent = parent;
      t.position.set(x, y, 0);
      return t;
    };
    const body = node("body", this.root, 0, 0);
    const hips = node("hips", body, 0, BODY.hipY - PLAYER_HEIGHT / 2);
    const torso = node("torso", hips, 0, 0);
    const shoulderL = node("shL", torso, -BODY.shoulderHalf, BODY.shoulderY);
    const shoulderR = node("shR", torso, BODY.shoulderHalf, BODY.shoulderY);
    const legL = node("legL", hips, -BODY.hipHalf, 0);
    const legR = node("legR", hips, BODY.hipHalf, 0);
    this.j = {
      body,
      hips,
      torso,
      shoulderL,
      shoulderR,
      elbowL: node("elL", shoulderL, 0, -BODY.upperArm),
      elbowR: node("elR", shoulderR, 0, -BODY.upperArm),
      legL,
      legR,
      kneeL: node("knL", legL, 0, -BODY.thigh),
      kneeR: node("knR", legR, 0, -BODY.thigh),
    };
    this.setLook(look);
  }

  /** 足元から体の中心までの高さ（大きさの倍率を含む） */
  get halfHeight(): number {
    return (PLAYER_HEIGHT / 2) * this.root.scaling.y;
  }

  /** 見た目を作り直す（職業が変わったとき） */
  setLook(look: CharLook): void {
    for (const m of this.meshes) m.dispose();
    this.meshes = [];
    const j = this.j;
    this.part(j.torso, "torso", (p) => buildTorso(p, look));
    for (const side of [-1, 1] as const) {
      const sh = side < 0 ? j.shoulderL : j.shoulderR;
      const el = side < 0 ? j.elbowL : j.elbowR;
      const weapon = side > 0 || look.weapon === "daggers" ? look.weapon : "none";
      this.part(sh, `arm${side}`, (p) => {
        buildUpperArm(p, look);
        if (!look.detailed) {
          p.offsetY = -BODY.upperArm;
          buildForeArm(p, look, weapon);
        }
      });
      if (look.detailed) this.part(el, `fore${side}`, (p) => buildForeArm(p, look, weapon));
      if (side > 0 && look.weapon === "staff") {
        // 杖の先の玉だけは光らせる（別の材質なので、別のメッシュにする）
        this.part(look.detailed ? el : sh, "orb", (p) => {
          p.offsetY = look.detailed ? 0 : -BODY.upperArm;
          p.sphere(CHAR_COLORS.orb, 0.2, 0, STAFF_TOP, 0.02);
        }, 0.8);
      }
      const leg = side < 0 ? j.legL : j.legR;
      const knee = side < 0 ? j.kneeL : j.kneeR;
      this.part(leg, `thigh${side}`, (p) => {
        p.box(CHAR_COLORS.pants, BODY.legWidth, BODY.thigh, BODY.legWidth, 0, -BODY.thigh / 2, 0);
        if (!look.detailed) {
          p.offsetY = -BODY.thigh;
          buildShin(p);
        }
      });
      if (look.detailed) this.part(knee, `shin${side}`, buildShin);
    }
  }

  private part(parent: TransformNode, n: string, fill: (p: Parts) => void, glow = 0): void {
    const p = new Parts(this.scene);
    fill(p);
    if (p.count === 0) return;
    const mesh = p.build(`${this.name}-${n}`, glow);
    mesh.parent = parent;
    castShadow(mesh);
    this.meshes.push(mesh);
  }
}

/** 杖の玉の中心の高さ（肘から）と、杖の長さ */
const STAFF_TOP = 0.66;
const STAFF_LEN = 1.6;

/** 胴と頭。原点は腰 */
function buildTorso(p: Parts, look: CharLook): void {
  const { torso, chestWidth: w, chestDepth: d, head, headUp } = BODY;
  const flatZ = (m: Mesh, k = d / w): void => {
    m.scaling.z = k;
  };
  p.box(CHAR_COLORS.pants, 0.36, 0.2, 0.24, 0, -0.05, 0);
  flatZ(p.cyl(look.cloth, w, w * 0.85, torso, 0, torso / 2, 0, 8));
  flatZ(p.cyl(look.trim, w * 0.9, w * 0.9, 0.07, 0, 0.05, 0, 8));
  p.cyl(CHAR_COLORS.skin, 0.13, 0.15, 0.12, 0, torso + 0.04, 0, 6);
  // 頭と髪（髪は少し後ろ上にずらして、顔が見えるようにする）
  const hy = torso + headUp;
  p.sphere(CHAR_COLORS.skin, head, 0, hy, 0);
  p.sphere(look.hair, head * 1.08, 0, hy + 0.07, -0.05, 0.9);
  p.box(look.hair, head * 0.8, 0.1, 0.08, 0, hy + 0.15, head * 0.36);
  for (const s of [-1, 1]) p.box(CHAR_COLORS.eye, 0.07, 0.11, 0.03, s * 0.095, hy - 0.01, head / 2 - 0.02);
  if (look.outfit === "armor") {
    flatZ(p.cyl(CHAR_COLORS.armor, w * 1.12, w * 0.98, torso * 0.55, 0, torso * 0.68, 0, 8), 0.7);
    p.box(CHAR_COLORS.armorDark, 0.08, torso * 0.5, 0.05, 0, torso * 0.66, d * 0.62);
    // 腰の前垂れ
    p.box(look.trim, 0.3, 0.26, 0.05, 0, -0.14, d * 0.5);
  } else if (look.outfit === "robe") {
    // 足元近くまでのすそ（脚はこの中で動く）
    p.cyl(look.cloth, w * 0.95, 0.8, 0.7, 0, -0.31, 0, 10);
    p.cyl(look.trim, 0.82, 0.82, 0.06, 0, -0.64, 0, 10);
    flatZ(p.cyl(look.trim, 0.3, w * 0.9, 0.12, 0, torso - 0.02, 0, 8));
  } else {
    p.cyl(look.cloth, w * 0.9, w * 1.05, 0.22, 0, -0.08, 0, 8);
  }
  if (look.hat) {
    p.cyl(look.cloth, 0.78, 0.78, 0.04, 0, hy + 0.22, 0, 12);
    p.cyl(look.cloth, 0, 0.42, 0.5, 0, hy + 0.47, -0.04, 8).rotation.x = -0.25;
    p.cyl(look.trim, 0.42, 0.44, 0.07, 0, hy + 0.27, 0, 12);
  }
  if (look.extras) {
    p.offsetY = -BODY.hipY;
    look.extras(p);
    p.offsetY = 0;
  }
}

/** 二の腕。原点は肩 */
function buildUpperArm(p: Parts, look: CharLook): void {
  const { upperArm: a, armWidth: aw } = BODY;
  p.box(look.cloth, aw, a + 0.04, aw, 0, -a / 2 + 0.02, 0);
  if (look.outfit === "armor") p.sphere(CHAR_COLORS.armor, 0.22, 0, -0.02, 0, 0.75);
  if (look.outfit === "robe") p.cyl(look.trim, aw * 1.5, aw * 1.5, 0.05, 0, -a + 0.03, 0, 6);
}

/** 腕の先と手と武器。原点は肘。武器は右手に持つ */
function buildForeArm(p: Parts, look: CharLook, weapon: CharLook["weapon"]): void {
  const tier = look.weaponTier ?? 0;
  const tierColor = WEAPON_TIER_COLORS[tier] ?? null;
  const blade = tierColor ?? CHAR_COLORS.blade;
  const wood = tierColor ?? CHAR_COLORS.staff;
  const gold = tierColor ?? CHAR_COLORS.guard;
  const { foreArm: f, armWidth: aw } = BODY;
  const sleeve = look.outfit === "robe" ? look.cloth : CHAR_COLORS.skin;
  p.box(sleeve, aw * 0.9, f, aw * 0.9, 0, -f / 2, 0);
  if (look.outfit === "armor") p.box(CHAR_COLORS.armorDark, aw * 1.1, f * 0.5, aw * 1.1, 0, -f * 0.55, 0);
  const hy = -f - 0.05;
  p.sphere(CHAR_COLORS.skin, 0.13, 0, hy, 0);
  if (weapon === "sword") {
    // 柄を握り、刃は前へ向ける
    p.box(CHAR_COLORS.hilt, 0.05, 0.05, 0.2, 0, hy, 0.02);
    p.box(CHAR_COLORS.guard, 0.26, 0.05, 0.06, 0, hy, 0.13);
    p.box(blade, 0.07, 0.025, 0.86, 0, hy, 0.59);
  } else if (weapon === "staff") {
    const top = STAFF_TOP - 0.1;
    p.cyl(CHAR_COLORS.staff, 0.06, 0.07, STAFF_LEN, 0, top - STAFF_LEN / 2, 0.02, 6);
    p.cyl(gold, 0.16, 0.06, 0.12, 0, top - 0.02, 0.02, 6);
  } else if (weapon === "greatsword") {
    // 大剣：長く幅広い刃
    p.box(CHAR_COLORS.hilt, 0.06, 0.06, 0.3, 0, hy, 0.02);
    p.box(CHAR_COLORS.guard, 0.38, 0.07, 0.08, 0, hy, 0.19);
    p.box(blade, 0.2, 0.04, 1.3, 0, hy, 0.88);
  } else if (weapon === "daggers") {
    // 双剣：短い刃（両手に1本ずつ）
    p.box(CHAR_COLORS.hilt, 0.04, 0.04, 0.14, 0, hy, 0.02);
    p.box(CHAR_COLORS.guard, 0.14, 0.04, 0.04, 0, hy, 0.1);
    p.box(blade, 0.05, 0.02, 0.4, 0, hy, 0.32);
  } else if (weapon === "bow") {
    // 弓：縦に立てた弧（3つの箱で曲がりを出す）と弦
    p.box(wood, 0.06, 0.5, 0.07, 0, hy + 0.6, 0.12);
    p.box(wood, 0.06, 0.5, 0.07, 0, hy + 0.0, 0.12);
    p.box(wood, 0.06, 0.3, 0.09, 0, hy + 0.3, 0.17);
    p.box(CHAR_COLORS.blade, 0.015, 1.1, 0.015, 0, hy + 0.3, 0.06);
  } else if (weapon === "lyre") {
    // 楽器（竪琴）：金の枠と弦
    p.box(gold, 0.05, 0.5, 0.05, 0, hy + 0.2, 0.12);
    p.box(gold, 0.05, 0.05, 0.4, 0, hy + 0.45, 0.3);
    p.box(gold, 0.05, 0.05, 0.4, 0, hy - 0.05, 0.3);
    p.box(CHAR_COLORS.blade, 0.015, 0.5, 0.015, 0, hy + 0.2, 0.3);
  }
  // 上位の武器には、握りのあたりに飾りの玉を付ける
  if (weapon !== "none" && tier >= WEAPON_GEM_TIER) p.sphere(CHAR_COLORS.orb, 0.09, 0.07, hy + 0.05, 0.1);
}

/** すねと靴。原点は膝 */
function buildShin(p: Parts): void {
  const s = BODY.shin;
  p.box(CHAR_COLORS.pants, BODY.legWidth * 0.92, s - 0.1, BODY.legWidth * 0.92, 0, -(s - 0.1) / 2, 0);
  p.box(CHAR_COLORS.boots, 0.2, 0.18, 0.3, 0, -s + 0.09, 0.04);
}
