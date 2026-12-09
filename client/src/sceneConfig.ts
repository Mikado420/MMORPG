import type { EnemyKind } from "@mmorpg/shared";

// 見た目だけに使う仮の数値（ゲームの仕組みに関わる数値は shared/ に置く）
export const SCENE = {
  /** 草原らしい、柔らかな朝の空。霧は地平線に近い淡い色にして、遠くを空に溶かす */
  skyColor: "#A8D2EE",
  fogColor: "#D9E8EA",
  groundColor: "#5E8C46",
  groundSize: 2000,
  fogStart: 600,
  fogEnd: 3000,
  /** 空からの光（上は青白く、下は草の照り返し）と、朝の低い太陽（暖かい色） */
  skyLight: "#FFFFFF",
  skyLightGround: "#8FA874",
  skyLightIntensity: 0.55,
  sunColor: "#FFE8C2",
  sunIntensity: 1.0,
  sunDirection: [-0.55, -0.6, -0.45],
  cameraDistance: 40,
  cameraBeta: 1.3,
} as const;

// カメラ・操作の見た目まわりの数値
/** 細いものがカメラとキャラの間に入ったときに消す条件：調べる範囲（m）、線のどのあたりから調べるか（キャラのすぐそばは除く）、カメラの先まで、余裕の太さ（m） */
export const OCCLUDE = { range: 40, nearT: 0.12, farT: 0.1, margin: 0.35 } as const;

export const CAMERA = {
  distance: 9.5,
  /** 水平に近い角度（0 で真上から、π/2 で真横）。空と遠くの景色が画面の上半分に入る */
  beta: 1.4,
  minBeta: 0.3,
  maxBeta: Math.PI / 2 - 0.05,
  /** 注視点の高さ（キャラの足元から） */
  targetHeight: 3.2,
  /** 洞窟など低い天井の中での注視点の高さ */
  indoorTargetHeight: 1.4,
  /** 視野（縦、ラジアン）。ダッシュ中は dashFov まで広げ、広がる・戻る速さは fovSharpness */
  fov: 0.95,
  dashFov: 1.08,
  fovSharpness: 4,
  /** 画面のドラッグ1pxあたりの回転（ラジアン） */
  rotateSpeed: 0.005,
  /** 追従のなめらかさ（大きいほど速く追いつく） */
  followSharpness: 12,
  /** 坂や崖でカメラが地面にめり込まないように：調べる点の数、地面からあける高さ（m）、いちばん近い距離（m）、離れるときの戻りの速さ */
  groundSteps: 8,
  groundClearance: 0.8,
  minDistance: 3,
  returnSharpness: 3,
  /** 王都の建物がカメラの前をさえぎるとき、この高さ（地面から、m）より下の線だけ調べる（屋根より上ならさえぎらない） */
  buildingTop: 18,
} as const;

// スマホ操作の見た目・操作感の数値
export const TOUCH = {
  /** スティックの外円の半径（px） */
  stickRadius: 56,
  /** この割合より小さい傾きは無視する（0〜1） */
  deadZone: 0.15,
  /** 右側スワイプの感度（ドラッグ1pxぶんの倍率） */
  swipeScale: 1,
} as const;

// 通信のずれを目立たなくするための見た目の数値
export const NET_VIEW = {
  /** 自分の位置がサーバーの結果で直されたとき、ずれを消す速さ（大きいほど速い） */
  correctionSharpness: 10,
  /** これより大きくずれたら、なめらかにせず一気に直す（m） */
  snapDistance: 4,
} as const;

// 地形の見た目・重さに関わる数値（スマホで重いときは URL に ?lod=0.6 のように付けて粗くできる）
export const TERRAIN = {
  /** 1つの区画の大きさ（マス数）。1000 を割り切れ、LOD の間隔でも割り切れる数 */
  chunkCells: 50,
  /** LOD ごとの頂点の間隔（マス数）。0 が一番細かい */
  lodSteps: [1, 2, 5, 10],
  /** 区画の中心からの距離（m）。この距離を超えたら次の LOD に切り替える */
  lodDistances: [110, 240, 480],
  /** 切り替えの行き来がちらつかないための余裕（m） */
  lodHysteresis: 20,
  /** これより遠い区画は描かない（m）。霧の終わりより少し先 */
  drawDistance: 1250,
  /** 1フレームに作り直してよい区画の数 */
  rebuildsPerFrame: 3,
  /** 区画のすき間を隠すスカートの深さ（LOD の間隔 × この値、m） */
  skirtPerStep: 4,
  seaColor: "#2F7FB5",
  lakeColor: "#3A8FC4",
  waterAlpha: 0.7,
  /** 海の水面の広さ（m）。大陸の外まで届かせる */
  seaSize: 6000,
  /** 湖の水面の粗さ（マス数） */
  lakeStep: 4,
} as const;

// 通常攻撃の見た目（当たり判定には関係しない）
export const ATTACK_FX = {
  color: "#FFF4D6",
  /** 出す高さ（足元から、m） */
  height: 0.9,
  /** 出している時間（秒） */
  duration: 0.2,
  /** 最初の不透明さ（0〜1） */
  alpha: 0.6,
} as const;

// HP のバーとダメージの数字の見た目
export const COMBAT_UI = {
  /** これより遠い敵の HP のバーは出さない（m） */
  enemyBarDistance: 40,
  /** ダメージの数字が出ている時間（秒） */
  damageNumberSec: 0.9,
  /** レベルアップの文字が出ている時間（秒） */
  levelUpSec: 2,
  /** ダメージの数字が上へ動く量（px） */
  damageNumberRise: 40,
  /** ダメージの数字を出す高さ（足元から、m） */
  damageNumberHeight: 2.0,
  /** ダメージの数字が横へ飛ぶ量（px）／出た直後に跳ね上がる量（px）／強い攻撃のときの大きさの倍率 */
  damageNumberDrift: 28,
  damageNumberPop: 14,
  damageBigScale: 1.45,
  /** プレイヤーの頭の上に出す名前の高さ（足元から、m） */
  nameTagHeight: 2.25,
  /** これより遠いプレイヤーの名前は出さない（m） */
  nameTagDistance: 40,
  /** 当たったときに敵が揺れる時間（秒） */
  hitShakeSec: 0.25,
  /** HP が 0 になった敵が倒れる角度（ラジアン） */
  downTilt: 1.3,
} as const;

/** 魔法の見た目（当たり判定には関係しない。height は地面からの高さ m、size は太さ m） */
export const MAGIC_FX = {
  bolt: { color: "#9FE8FF", size: 0.36, height: 1.1 },
  fireball: { color: "#FF8A2A", size: 0.8, height: 1.1, glow: "#FFD27A" },
  /** 矢（細長く見せる。stretch は進む向きの長さの倍率） */
  arrow: { color: "#F2E2B0", size: 0.22, height: 1.2, stretch: 8 },
  rapid: { color: "#F2E2B0", size: 0.22, height: 1.2, stretch: 8 },
  backstep: { color: "#BFE8A0", size: 0.22, height: 1.2, stretch: 8 },
  /** 聖職者の音撃（淡い金色の音の弾） */
  sonic: { color: "#FFE58A", size: 0.5, height: 1.1, glow: "#FFF6C8" },
  /** 聖職者の演奏：効果が届く範囲まで地面に広がる輪の色（1：癒しの調べ、2：戦いの行進曲）・出ている時間（秒）・濃さ */
  playColors: { 1: "#7CFFA8", 2: "#FFB45E" },
  playSec: 0.8,
  playAlpha: 0.45,
  /** 弾が当たった・飛びきったときの光が出ている時間（秒） */
  burstSec: 0.35,
  /** 瞬間移動の光の柱が出ている時間（秒）・太さ・高さ（m） */
  blinkSec: 0.45,
  blinkColor: "#C9A8FF",
  blinkWidth: 1.4,
  blinkHeight: 2.6,
} as const;

/** スキルの斬撃の色 */
export const SKILL_FX = {
  slashColor: "#9FE3FF",
  thrustColor: "#FFD27A",
} as const;

/** スキルツリーの新しいスキル（挑発・受け流しなど）の見た目の色（輪・扇形） */
export const TREE_SKILL_FX = {
  provoke: "#FFE27A",
  parry: "#8FD4FF",
  flame_blade: "#FF8A3C",
  mana_slash: "#B58CFF",
  blood_surge: "#E5333A",
  whirlwind: "#FFB36B",
  charge_slash: "#FFD27A",
  skullsplit: "#FF6A4A",
  stealth: "#6B5BA8",
  poison_blade: "#7CD65A",
  dance: "#9FE8D0",
  gale: "#B9F0FF",
  aimed_shot: "#FFF0A0",
  weak_shot: "#FFE060",
  spread_shot: "#C8E87A",
  trap: "#B08A5A",
  water_lance: "#6FC3FF",
  fire_spirit: "#FF8A3C",
  earth_spirit: "#A8814F",
  blessing_song: "#FFE9A0",
  purify: "#B8F0D8",
  discord: "#C58CFF",
  /** 受け流しの輪の大きさ・炎刃・血の昂ぶりの輪の大きさ（m） */
  selfRingRadius: 1.8,
} as const;

/** 魔道士の精霊の見た目：色・大きさ（半径 m）・持ち主の中心からの位置（m）と、浮かぶ速さ・高さ */
export const SPIRIT_FX = {
  fire: { color: "#FF9A3C", radius: 0.22, x: 0.8, y: 0.3, z: 0.2 },
  earth: { color: "#B89A5A", radius: 0.32, x: -0.8, y: 0.0, z: 0.2 },
  bobSpeed: 3,
  bobHeight: 0.12,
} as const;

/** 剣闘士・盗賊の斬撃の色と、回り込みの輪の大きさ（m） */
export const MELEE_FX = {
  gladiator: "#FFB36B",
  gladiatorLeap: "#FF8A4A",
  thief: "#C9B6FF",
  thiefFlank: "#8F7BFF",
  flankRingRadius: 1.2,
} as const;

/** 敵の色 */
export const ENEMY_LOOK = {
  slime: { body: "#6ED8A8", shine: "#F0FFF6", eye: "#1E2A24" },
  rabbit: { body: "#C9A27A", ear: "#B98E66", horn: "#FFF3C4", eye: "#201810", tail: "#FFFFFF" },
  wild_dog: { body: "#8A7A68", belly: "#B8A890", ear: "#5E5246", eye: "#F2D24A", nose: "#1E1A16" },
  boar: { body: "#6E5038", mane: "#3E2C1E", snout: "#C98E78", tusk: "#FFF6DC", eye: "#1A1410" },
  boarKing: { body: "#4A3A44", mane: "#C8C4CC", snout: "#B87C70", tusk: "#FFE9A8", eye: "#FF5A3A", crown: "#E8C85A" },
  goblin: { skin: "#7FAE4E", cloth: "#7A5A3A", club: "#8C6A44", eye: "#FFE45A", ear: "#6E9A40" },
  goblinArcher: { skin: "#8FB65A", hood: "#4E6A3A", bow: "#6A4A2A", string: "#E8E0C8", quiver: "#7A4E2E", eye: "#FFE45A" },
  goblinShaman: { skin: "#6E9A5A", robe: "#4A3A6A", staff: "#5A4632", skull: "#EDE6D2", orb: "#B070FF", eye: "#FF7AF0" },
  goblinChief: { skin: "#6E9A40", armor: "#5A4A3A", club: "#5A4026", spike: "#C8C4BC", horn: "#F2E2B0", gold: "#E8C85A", eye: "#FF5A3A" },
  // 夜の敵（E6）
  ghost: { body: "#C8D8E8", rag: "#98B0C8", eye: "#20283A" },
  walkingScarecrow: { pole: "#5A4028", straw: "#D9B65A", cloth: "#6A4A5A", head: "#E8892A", hat: "#3A2A44", eye: "#FFE45A" },
  fairy: { skin: "#A0467E", horn: "#2E2236", wing: "#5A2E5E", teeth: "#F8F0D8", eye: "#FFD84A" },
  skeleton: { bone: "#E8E2D0", eye: "#9AD8FF", rust: "#8A5A3A", shield: "#6A4A32" },
} as const;

/** 夜の敵の動きの見た目（速さは 1秒あたりの回数×2π、高さは m） */
export const NIGHT_ENEMY_ANIM = {
  ghostBobSpeed: 2.2,
  ghostBobHeight: 0.18,
  fairyFlutterSpeed: 14,
  fairyFlutterHeight: 0.12,
  /** 姿を消しているインプが、ちらつく速さと、見える波の高さ（大きいほど、ちらつきがまれ） */
  fairyFlickerSpeed: 7,
  fairyFlickerLevel: 0.85,
  skeletonStepSpeed: 9,
} as const;

/** 遠くから撃つ敵の弾の見た目（height は地面からの高さ m、size は太さ m、stretch は前後の伸ばし） */
export const SHOT_LOOK: {
  height: number;
  kinds: Partial<Record<EnemyKind, { color: string; size: number; stretch: number }>>;
} = {
  height: 1.1,
  kinds: {
    goblin_archer: { color: "#F2D9A0", size: 0.14, stretch: 7 },
    goblin_shaman: { color: "#C080FF", size: 0.5, stretch: 1 },
    water_spirit: { color: "#7FD8FF", size: 0.55, stretch: 1.4 },
    walking_scarecrow: { color: "#B8E060", size: 0.5, stretch: 1 },
  },
};

/** 激昂した敵の見た目（scale は体の大きさの倍率） */
export const RAGE_LOOK = { scale: 1.12, label: "【激昂】" } as const;

/** 敵の頭の上に出す HP のバーの高さ（足元から、m） */
export const ENEMY_BAR_HEIGHT: Record<EnemyKind, number> = {
  scarecrow: 2.4,
  slime: 1.6,
  rabbit: 1.6,
  wild_dog: 1.7,
  boar: 2.2,
  goblin: 2.1,
  goblin_archer: 2.1,
  goblin_shaman: 2.2,
  goblin_chief: 3.6,
  boar_king: 4.4,
  lake_frog: 1.5,
  giant_catfish: 2.0,
  water_spirit: 3.0,
  ruin_golem: 2.8,
  ruin_guardian: 4.6,
  forest_wolf: 1.8,
  poison_shroom: 2.3,
  treant: 5.6,
  mushroom_king: 4.6,
  king_clone: 3.4,
  mist_eagle: 2.6,
  rock_lizard: 1.8,
  harpy: 2.2,
  crystal_slime: 1.9,
  mist_lord: 5.4,
  moss_guardian: 5.4,
  forest_guardian: 8.2,
  forest_spirit: 2.6,
  shipwreck_ghost: 2.4,
  walking_scarecrow: 2.9,
  mischief_fairy: 1.6,
  skeleton_soldier: 2.1,
};

/** 敵の動きの見た目（当たり判定には関係しない） */
export const ENEMY_ANIM = {
  /** 歩くときに跳ねる速さ（1秒あたりの回数×2π）と高さ（m） */
  slimeHopSpeed: 8,
  slimeHopHeight: 0.22,
  rabbitHopSpeed: 13,
  rabbitHopHeight: 0.25,
  /** 四つ足（ハウンド・猪）の走る揺れの速さと高さ、ゴブリンの歩く揺れ */
  beastTrotSpeed: 14,
  beastTrotHeight: 0.08,
  goblinStepSpeed: 10,
  /** 倒れて消えるまでの時間（秒） */
  deathSec: 0.6,
} as const;

/** 落ちているアイテムの見た目 */
export const DROP_LOOK = {
  slime_jelly: "#7EE8B8",
  rabbit_fur: "#E2CCA8",
  beast_meat: "#B5452F",
  bone: "#F4EEDD",
  beast_fang: "#F6F0DA",
  boar_meat: "#D0604A",
  hard_hide: "#8A5E3A",
  crude_iron: "#8A929C",
  boar_king_tusk: "#FFE08A",
  old_arrowhead: "#B8B0A0",
  curse_bone: "#E6DCC4",
  chief_horn: "#F2D27A",
  /** 自分で光る強さ（0〜1。目立たせるため） */
  glow: 0.35,
  /** 浮かぶ高さ（m）、上下に揺れる幅（m）、回る速さ（ラジアン/秒） */
  height: 0.35,
  bob: 0.08,
  spin: 2,
} as const;

/** 画面のお知らせ（拾った・レベルが上がった）の見た目 */
export const NOTICE_UI = {
  /** お知らせを出している時間（秒） */
  sec: 2.5,
  /** 一度に出しておくお知らせの最大数 */
  max: 4,
  /** 経験値やレベルアップの文字を出す高さ（足元から、m） */
  floatHeight: 2.3,
} as const;
