/**
 * 人の形のキャラ（プレイヤー・NPC）の見た目の数値。
 * 長さは m、角度はラジアン、時間は秒。足元が y=0、前が +z。
 * 回転の向き：x を負にすると腕・脚が前へ振れ、正にすると後ろへ振れる
 */

/** 体の寸法 */
export const BODY = {
  /** 股関節の高さ（＝脚の長さ） */
  hipY: 0.86,
  thigh: 0.43,
  shin: 0.43,
  legWidth: 0.19,
  /** 左右の股関節の間の半分 */
  hipHalf: 0.12,
  /** 腰から肩までの高さ */
  torso: 0.48,
  chestWidth: 0.44,
  chestDepth: 0.26,
  /** 肩の位置（腰から） */
  shoulderY: 0.44,
  shoulderHalf: 0.29,
  upperArm: 0.3,
  foreArm: 0.29,
  armWidth: 0.14,
  /** 頭の大きさ（アニメ調なので少し大きめ）と、首の付け根から頭の中心まで */
  head: 0.5,
  headUp: 0.25,
} as const;

/** 色。肌と、職業ごとの服（自分とほかの人で色を変えて見分ける） */
export const CHAR_COLORS = {
  skin: "#F6D3B5",
  eye: "#2A2A36",
  boots: "#5A4030",
  pants: "#4A4A5E",
  hair: { self: "#6B4228", remote: "#2F3048" },
  /** cloth は服の主な色、trim はふち・ベルトなどの色 */
  self: {
    swordsman: { cloth: "#E8A84A", trim: "#B8452E" },
    mage: { cloth: "#9B6BE0", trim: "#FFE08A" },
    gladiator: { cloth: "#C0392B", trim: "#3A3A3A" },
    thief: { cloth: "#3C4A5C", trim: "#8FD8A0" },
    hunter: { cloth: "#5E8C3A", trim: "#8A5A2A" },
    cleric: { cloth: "#F2EBDD", trim: "#E8C547" },
  },
  remote: {
    swordsman: { cloth: "#4A90E2", trim: "#24448F" },
    mage: { cloth: "#6E5AB8", trim: "#F2D24A" },
    gladiator: { cloth: "#8E3A34", trim: "#2A2A2A" },
    thief: { cloth: "#2C3644", trim: "#5FA878" },
    hunter: { cloth: "#46692C", trim: "#6A4420" },
    cleric: { cloth: "#D8D0C0", trim: "#C8A53A" },
  },
  armor: "#C9D2DC",
  armorDark: "#8C98A8",
  blade: "#E4ECF4",
  hilt: "#8A5A2A",
  guard: "#D8B048",
  staff: "#7A5230",
  orb: "#8FD8FF",
} as const;

/** 武器の段階ごとの色（0：最初の武器は職業ごとのもとの色のまま。1：銅、2：王牙、3：角飾り、4：王胞子、5：守護神の角） */
export const WEAPON_TIER_COLORS: readonly (string | null)[] = [null, "#C8794A", "#EFE6CC", "#8FA8C8", "#B58AE0", "#7FC8D8", "#6FE0A0"];
/** この段階から、武器に飾りの玉が付く */
export const WEAPON_GEM_TIER = 4;

/** 動きの大きさと速さ */
export const CHAR_ANIM = {
  /** 走るときの脚の振れ幅（最大）。歩きはこの割合まで小さくなる */
  legSwing: 0.62,
  legSwingDash: 0.78,
  /** ゆっくり歩くときの振れ幅の下限（最大に対する割合） */
  minSwingFrac: 0.4,
  /** 膝を後ろへ曲げる最大の角度 */
  kneeBend: 1.25,
  armSwing: 0.75,
  /** 走るときの肘の曲げ */
  elbowRun: -1.2,
  elbowIdle: -0.15,
  /** 1歩ごとの上下の揺れ（m） */
  bob: 0.06,
  /** ダッシュで前に傾ける角度（胴・全体） */
  dashLeanTorso: 0.32,
  dashLeanBody: 0.08,
  /** この速さ（m/秒）で、立ち止まりから走りへ切り替わりきる */
  runBlendSpeed: 2,
  /** 呼吸の速さ（回/秒）と大きさ */
  breathRate: 0.35,
  breath: 0.025,
  /** 回避の転がりにかける時間（移動の回避より少し長くして、1回転を見せる） */
  rollSec: 0.36,
  /** 回避の転がり：体を丸める膝の曲げ */
  rollTuck: 1.6,
  /** 倒れたときに地面から浮かせる高さ（m） */
  downLift: 0.16,
  /** 攻撃・スキルの動きの長さ */
  attackSec: 0.38,
  skillSec: 0.5,
  /** 動きの切り替わりのなめらかさ（大きいほど速く追いつく） */
  blendSharpness: 12,
} as const;
