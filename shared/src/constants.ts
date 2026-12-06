// client と server の両方で使う数値・名前をここにまとめる

/** 開発中（npm run dev）に server が待ち受けるポート */
export const SERVER_PORT = 2567;

/** 第1大陸のルーム名 */
export const WORLD_ROOM_NAME = "world";

/** 1つのルームに入れる最大人数 */
export const WORLD_ROOM_MAX_CLIENTS = 50;

/** プレイヤーの歩く速さ（m/秒） */
export const PLAYER_WALK_SPEED = 6;

/** プレイヤーの仮カプセルの高さ（m） */
export const PLAYER_HEIGHT = 1.8;

/** プレイヤーの仮カプセルの半径（m） */
export const PLAYER_RADIUS = 0.4;

/** 回避で進む距離（m） */
export const DODGE_DISTANCE = 6;

/** 回避にかかる時間（秒） */
export const DODGE_DURATION = 0.25;

/** 回避が終わってから次に回避できるまでの時間（秒） */
export const DODGE_COOLDOWN = 0.6;

// ---- 世界の広さ ----

/** 移動できる範囲（原点から東西南北それぞれ、m）。第1大陸は約2km四方 */
export const WORLD_HALF_SIZE = 1000;

/**
 * 出現位置の中心（m）。王都の中央あたり。
 * 地形図スクリプトの王都（マス x=500、y=878）にあたり、城壁の内側の入れる場所
 */
export const SPAWN_X = 0;
export const SPAWN_Z = -757;

/** 入室したときに出現する範囲の半径（m）。重ならないように少しずらす */
export const SPAWN_RADIUS = 4;

/** 歩いて登れる斜面の最大の角度（度）。これより急な所（崖・渓谷の壁）には入れない */
export const MAX_WALK_SLOPE_DEG = 40;

// ---- マルチプレイの同期 ----

/** 移動の計算を1秒に何回行うか（client と server で同じ値） */
export const SIM_TICK_RATE = 30;

/** 移動の計算1回ぶんの時間（秒） */
export const SIM_DT = 1 / SIM_TICK_RATE;

/** server が全員の位置を配る間隔（ミリ秒） */
export const STATE_PATCH_INTERVAL_MS = 50;

/** ほかのプレイヤーを、どれだけ遅らせて表示するか（ミリ秒）。間を補うために使う */
export const REMOTE_INTERP_DELAY_MS = 100;

/** server がためておける入力の最大数（これを超えたら古いものから捨てる） */
export const MAX_QUEUED_INPUTS = 30;

/** 通信のゆれを吸収するため、server が一度に続けて処理できる入力の数 */
export const INPUT_BURST = 5;

/**
 * server の入力のたまりがこの数を超えたら、1回の計算で2つずつ処理して追いつく。
 * ふだんは1回に1つだけ処理し、ほかのプレイヤーから見た動きを滑らかにする
 */
export const INPUT_CATCHUP_QUEUE = 6;

/**
 * client が入力をまとめて送る間隔（ミリ秒）。
 * Cloudflare の無料プランは受け取るメッセージの数に上限があるため、まとめて回数を減らす
 */
export const INPUT_SEND_INTERVAL_MS = 100;

/** 1つのメッセージに入れてよい入力の最大数（超えたメッセージは捨てる） */
export const MAX_INPUTS_PER_MESSAGE = 10;

/** 1つのメッセージの最大の長さ（文字数。超えたメッセージは捨てる） */
export const MAX_MESSAGE_LENGTH = 2000;

/** 1人の client が1秒に送れるメッセージの上限（超えたら切断） */
export const MAX_MESSAGES_PER_SECOND = 40;

/** サーバーへの接続を待つ最大の時間（ミリ秒） */
export const CONNECT_TIMEOUT_MS = 15_000;
