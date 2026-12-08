import { daylight } from "@mmorpg/shared";

/** サーバーの時計とのずれ（ミリ秒）。入室したときの welcome で合わせる */
let offset = 0;

export function syncServerTime(serverTime: number): void {
  offset = serverTime - Date.now();
}

/** サーバーの時計での今（ミリ秒） */
export function worldNow(): number {
  return Date.now() + offset;
}

/** 夜の度合い（0：昼 〜 1：夜） */
export function nightAmount(): number {
  return 1 - daylight(worldNow());
}
