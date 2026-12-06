// client と server の両方で使う数値・名前をここにまとめる

/** Colyseus サーバーの待ち受けポート */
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
