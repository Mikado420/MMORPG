// 古樹の森と森の村の見た目の数値・色（見た目だけ。当たり判定には関係しない）。配置は shared/forest.ts

/** 森の敵の色 */
export const FOREST_ENEMY_LOOK = {
  wolf: { body: "#5A5E58", belly: "#9A9C90", mane: "#3A3E3A", eye: "#9AF06A", nose: "#141614", leg: "#44484A" },
  shroom: { stem: "#E8DEC8", cap: "#8A4AA8", spot: "#E6F27A", gill: "#C8B0C8", eye: "#2A1A2A", arm: "#D8CCB4" },
  treant: { bark: "#5E4630", barkDark: "#463220", leaf: ["#3E6E34", "#4E7E3A", "#335E2E"], eye: "#D8F27A", moss: "#6E8E4A" },
  /** マッシドの傘・トレントの目が自分で光る強さ（0〜1） */
  glow: 0.25,
} as const;

/** 森の敵の動きの見た目 */
export const FOREST_ENEMY_ANIM = {
  /** マッシドがよちよち歩く速さと揺れ */
  shroomWaddleSpeed: 7,
  shroomWaddle: 0.12,
  /** トレントが歩く重い揺れの速さ */
  treantStepSpeed: 2.6,
} as const;

/** 叩きつけの予告（地面の円）と、ポイズンスポアの雲の見た目 */
export const FOREST_FX = {
  warnColor: "#FF7A3A",
  /** 予告の円の濃さ（構えの終わりに向かって濃くなる） */
  warnAlphaMin: 0.12,
  warnAlphaMax: 0.45,
  impactColor: "#D8C8A0",
  sporeColor: "#B86AE0",
  sporeCore: "#D8F27A",
  /** 胞子の雲の濃さ（芯は足し合わせて光らせるので薄め） */
  sporeAlpha: 0.32,
  sporeCoreAlpha: 0.16,
  /** 胞子の雲を作る玉の数 */
  sporePuffs: 7,
} as const;

/** 森の村の建物・小物の色（丸太の家、苔の屋根） */
export const FOREST_VILLAGE_COLORS = {
  log: ["#7A5634", "#8A6440", "#6E4C2E"],
  logEnd: "#B8925E",
  roof: "#4E6A3A",
  roofAlt: "#6A4E34",
  moss: "#5E8A44",
  door: "#4A3020",
  window: "#F2D88A",
  stone: "#8A8478",
  herb: ["#5FAE4A", "#7AC060", "#A8C070"],
  flower: "#E8D86A",
  pot: "#A06A48",
  sign: "#E0C890",
  cauldron: "#2E2E34",
  brew: "#7AF0B8",
  flask: ["#7AD8F0", "#E87AB8", "#B8F07A"],
  smoke: "#C8F0D8",
  lantern: "#FFD88A",
  fence: "#6E5236",
} as const;

/**
 * 森の木・茸・木漏れ日の置き方。数は quality（?deco=）で増減する。
 * 木は spacing（m）の格子ごとに、木の多さ（forestDensity）に合わせた確率で立てる
 */
export const FOREST_SCENERY = {
  /** 森を探す範囲（m） */
  minX: -800,
  maxX: 930,
  minZ: -10,
  maxZ: 1000,
  spacing: 6.5,
  /** 木の多さが 1 のときに木が立つ確率。森の縁（多さが小さい所）では低木と若木がまばらに生える */
  treeChance: 0.85,
  shrubChance: 0.22,
  /** 奥の森（奥らしさが大きい所）では、この確率で大きな老木にする */
  oldTreeChance: 0.12,
  /** 描く半径（m。quality=1 のとき）と、描き直すまでに動く距離（m）、升の大きさ（m） */
  viewRadius: 230,
  rebuildMove: 28,
  /** 森の中では、カメラのすぐ前（この距離 m まで）を描かない。キャラとカメラの間の木の葉で画面がふさがらないように */
  nearClip: 6,
  /** 森の外のカメラの近くの描かない距離（Babylon の初めの値） */
  nearClipDefault: 1,
  /** 近くを描かない距離を変えるときの、キャラの移動の目安（m） */
  nearClipMove: 3,
  /** キャラのまわりのこの距離（m）は、近くを描かない範囲に入れない */
  nearClipKeep: 3,
  bucket: 64,
  /** 道・見どころ・川・古樹から離す距離（m）と、木が立つ斜面の限界（法線の y） */
  keepRoad: 6,
  keepPoi: 11,
  keepRiver: 3,
  keepAncientTree: 24,
  minNormalY: 0.78,
  /** 光る茸（奥の森）：格子の間隔（m）と、奥らしさが 1 のときに生える確率 */
  mushroomSpacing: 9,
  mushroomChance: 0.4,
  /** 木漏れ日の光の筋：格子の間隔（m）と確率 */
  shaftSpacing: 26,
  shaftChance: 0.35,
} as const;

/** 森の木・茸・木漏れ日の色 */
export const FOREST_TREE_COLORS = {
  trunk: "#5A3E26",
  trunkOld: "#4A3424",
  leaf: ["#2F5A2A", "#3A6630", "#284F25"],
  pine: "#244A2C",
  oldLeaf: "#2A4A26",
  shrub: "#5E8A44",
  young: "#5A9A48",
  mushroomStem: "#E8F0E0",
  mushroomCap: ["#7AF0E0", "#9AD8FF", "#C8A8FF"],
  shaft: "#FFF4C8",
  /** 光る茸が自分で光る強さ、木漏れ日の濃さ */
  mushroomGlow: 0.85,
  shaftAlpha: 0.1,
} as const;

/**
 * 区間ごとの空・霧・光（古樹の森）。forest は森の縁〜森の中（木漏れ日の差す明るめの森）、
 * deep は奥の森（薄暗く、霧が近い）。プレイヤーの位置の森らしさ・奥らしさで混ぜる
 */
export const FOREST_AMBIENCE = {
  fogColor: "#B4C8A8",
  skyTop: "#4F8C7E",
  fogStart: 70,
  fogEnd: 480,
  skyLightGround: "#4E6A3E",
  sunColor: "#F0F2C8",
  sunIntensity: 0.72,
  skyLightIntensity: 0.5,
} as const;

export const DEEP_FOREST_AMBIENCE = {
  fogColor: "#5E7660",
  skyTop: "#3C6258",
  fogStart: 28,
  fogEnd: 280,
  skyLightGround: "#2A3A28",
  sunColor: "#B8CCA0",
  sunIntensity: 0.38,
  skyLightIntensity: 0.38,
} as const;

/** 地面の色（森の中は濃い緑、奥はさらに暗い苔の色） */
export const FOREST_GROUND = { floor: "#3C6A37", deep: "#2C4A2A" } as const;
