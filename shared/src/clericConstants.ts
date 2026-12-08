// 聖職者（楽器）の数値（仮の値）。計算は shared/cleric.ts

/** 音撃（通常攻撃）：待ち時間（秒）、攻撃力の倍率、飛ぶ速さ（m/秒）、届く距離（m。近めの中距離）、弾の半径（m） */
export const SONIC_COOLDOWN = 0.8;
export const SONIC_POWER = 0.9;
export const SONIC_SPEED = 24;
export const SONIC_RANGE = 12;
export const SONIC_RADIUS = 0.45;
/** 演奏の効果（回復・強化）が届く距離（m）。自分を中心に、この距離以内のプレイヤー全員 */
export const CLERIC_SUPPORT_RANGE = 10;
/** 演奏（スキル）のあいだの時間（秒）と、そのあいだの歩く・ダッシュの速さの倍率（ゆっくり動ける） */
export const CLERIC_PLAY_SEC = 1.2;
export const CLERIC_PLAY_SPEED_MULT = 0.5;
/** 癒しの調べ：回復量 = 受ける人の最大 HP × HEAL_MAX_HP_RATIO ＋ 聖職者の攻撃力 × HEAL_ATTACK_RATIO */
export const HEAL_MP_COST = 8;
export const HEAL_COOLDOWN = 6;
export const HEAL_MAX_HP_RATIO = 0.2;
export const HEAL_ATTACK_RATIO = 1;
/** 戦いの行進曲：攻撃力を MARCH_ATTACK_MULT 倍にする（MARCH_SEC 秒。かけ直すと時間が戻る） */
export const MARCH_MP_COST = 6;
export const MARCH_COOLDOWN = 15;
export const MARCH_SEC = 30;
export const MARCH_ATTACK_MULT = 1.2;
