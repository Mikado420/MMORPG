// 動きの手応え（土ぼこり・風の線・ヒットストップ・カメラの揺れなど）の見た目の数値。
// 当たり判定には関係しない。数は画質（low・mid・high）ごとに変える

export const RUN_FX = {
  /** 土ぼこり：これより速く走っているときだけ出す（m/秒）／出す間隔（秒）／消えるまで（秒）／大きさ（m）／上へ浮く量（m） */
  dustMinSpeed: 4,
  dustInterval: 0.1,
  dustLife: 0.55,
  dustSize: 0.45,
  dustRise: 0.5,
  dustColor: "#CDBF9E",
  dustAlpha: 0.55,
  /** 使い回す数（画質ごと）。0 なら出さない */
  dustPool: { low: 0, mid: 10, high: 18 },
  /** 風の線：ダッシュ中だけ。長さ（m）／太さ（m）／消えるまで（秒）／出す間隔（秒）／キャラのまわりに散らす幅（m） */
  windLength: 2.2,
  windWidth: 0.05,
  windLife: 0.35,
  windInterval: 0.05,
  windSpread: 2.2,
  windColor: "#FFFFFF",
  windAlpha: 0.6,
  windPool: { low: 0, mid: 8, high: 14 },
  /** 回避の残像：出す間隔（秒）／消えるまで（秒）／色 */
  afterimageInterval: 0.045,
  afterimageLife: 0.3,
  afterimageColor: "#9FD8FF",
  afterimageAlpha: 0.45,
  afterimagePool: { low: 3, mid: 5, high: 6 },
} as const;

/** スキルの手応え：大技が当たったときの短い停止と揺れ（設定で切れる）、当たった所に出す属性の光と粒。見た目だけ */
export const SKILL_FX = {
  /** 大技（通常攻撃の6倍以上の1回）が当たったとき：画面を止める時間（秒）／カメラの揺れの大きさ（m）と続く時間（秒） */
  bigStopSec: 0.05,
  bigShakeAmp: 0.09,
  bigShakeSec: 0.22,
  /** 属性ごとの光の色（無属性は白っぽい） */
  colors: { none: "#FFF1CF", fire: "#FF7A2E", wind: "#9DFFB0", earth: "#D2A25A", water: "#5CB8FF", light: "#FFF3A0", dark: "#B26BFF" },
  /** 当たった所の光の玉：大きさ（m）／消えるまで（秒）。大技は bigScale 倍 */
  flashSize: 0.9,
  flashLife: 0.2,
  /** 飛び散る粒：1回に出す数（画質ごと。0 なら出さない）／大きさ（m）／消えるまで（秒）／飛ぶ速さ（m/秒）／上へ飛ぶ量／大技の倍率 */
  sparks: { low: 0, mid: 5, high: 9 },
  sparkSize: 0.16,
  sparkLife: 0.38,
  sparkSpeed: 4.5,
  sparkRise: 2.5,
  bigScale: 1.6,
  /** 使い回す数（画質ごと） */
  pool: { low: 4, mid: 36, high: 64 },
} as const;

export const HIT_FX = {
  /** ヒットストップ（自分の攻撃が敵に当たったときに、自分の動きを止める時間。秒）。強い攻撃は heavy */
  stopSec: 0.05,
  stopHeavySec: 0.09,
  /** ここから先は強い攻撃（ダメージ。弱点も強い攻撃にする） */
  heavyDamage: 20,
  /** 敵が白く光る時間（秒）と、光の強さ（頂点の色にかける倍率） */
  flashSec: 0.14,
  flashBoost: 4,
  /** のけぞり：押される距離（m）／戻るまでの時間（秒）／後ろへ傾く角度（ラジアン） */
  knockDistance: 0.45,
  knockSec: 0.22,
  knockLean: 0.25,
  /** カメラの揺れ：大きさ（m）／続く時間（秒）／揺れの速さ。強い攻撃は heavy */
  shakeAmp: 0.05,
  shakeHeavyAmp: 0.14,
  shakeSec: 0.18,
  shakeHeavySec: 0.28,
  shakeFreq: 38,
} as const;
