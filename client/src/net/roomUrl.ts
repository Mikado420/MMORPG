import { CAVE_PATH, isCaveId } from "@mmorpg/shared";

/** 洞窟の番号を入れる、URL の名前（?cave=…） */
const CAVE_PARAM = "cave";

/** 部屋を移るために読み込み直したことの印（sessionStorage。最初の画面を出さないために使う） */
const MOVED_KEY = "mmorpg.moved";

/** 今の画面が洞窟の中なら、その洞窟の番号（外の大陸なら null） */
export function caveIdFromUrl(): string | null {
  const id = new URLSearchParams(window.location.search).get(CAVE_PARAM);
  return isCaveId(id) ? id : null;
}

/** 洞窟の部屋の、server 上の path */
export function cavePath(id: string): string {
  return `${CAVE_PATH}?id=${id}`;
}

/**
 * 洞窟の中へ（id があれば）、または外の大陸へ（null）、画面を読み込み直して移る。
 * ほかの URL の指定（?server= など）はそのまま残す。戻るボタンで行き来しないよう、履歴は置き換える
 */
export function moveToRoom(id: string | null): void {
  try {
    sessionStorage.setItem(MOVED_KEY, "1");
  } catch {
    // 使えないときは、外に戻ったときに最初の画面がまた出るだけ
  }
  const url = new URL(window.location.href);
  if (id) url.searchParams.set(CAVE_PARAM, id);
  else url.searchParams.delete(CAVE_PARAM);
  window.location.replace(url.toString());
}

/** 部屋を移るために読み込み直したところか（印は1回で消す） */
export function takeRoomMoved(): boolean {
  try {
    const moved = sessionStorage.getItem(MOVED_KEY) === "1";
    sessionStorage.removeItem(MOVED_KEY);
    return moved;
  } catch {
    return false;
  }
}
