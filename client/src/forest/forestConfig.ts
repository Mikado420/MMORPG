// 古樹の森と森の村の見た目の数値・色（見た目だけ。当たり判定には関係しない）。配置は shared/forest.ts

/** 森の敵の色 */
export const FOREST_ENEMY_LOOK = {
  wolf: { body: "#5A5E58", belly: "#9A9C90", mane: "#3A3E3A", eye: "#9AF06A", nose: "#141614", leg: "#44484A" },
  shroom: { stem: "#E8DEC8", cap: "#8A4AA8", spot: "#E6F27A", gill: "#C8B0C8", eye: "#2A1A2A", arm: "#D8CCB4" },
  treant: { bark: "#5E4630", barkDark: "#463220", leaf: ["#3E6E34", "#4E7E3A", "#335E2E"], eye: "#D8F27A", moss: "#6E8E4A" },
  /** 毒キノコ人の傘・樹人の目が自分で光る強さ（0〜1） */
  glow: 0.25,
} as const;

/** 森の敵の動きの見た目 */
export const FOREST_ENEMY_ANIM = {
  /** 毒キノコ人がよちよち歩く速さと揺れ */
  shroomWaddleSpeed: 7,
  shroomWaddle: 0.12,
  /** 樹人が歩く重い揺れの速さ */
  treantStepSpeed: 2.6,
} as const;

/** 叩きつけの予告（地面の円）と、毒の胞子の雲の見た目 */
export const FOREST_FX = {
  warnColor: "#FF7A3A",
  /** 予告の円の濃さ（構えの終わりに向かって濃くなる） */
  warnAlphaMin: 0.12,
  warnAlphaMax: 0.45,
  impactColor: "#D8C8A0",
  sporeColor: "#B86AE0",
  sporeCore: "#D8F27A",
  /** 胞子の雲を作る玉の数 */
  sporePuffs: 7,
} as const;

/** 毒のとき、自分の HP のバーにかける色 */
export const POISON_LOOK = { bar: "#9A5AD8", badge: "#7A3AB8" } as const;
