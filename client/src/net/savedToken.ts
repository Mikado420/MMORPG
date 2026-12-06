import { isSaveToken } from "@mmorpg/shared";

/** 合言葉を入れておく、端末（localStorage）の場所の名前 */
const STORAGE_KEY = "mmorpg.token";

/**
 * 端末に保存した合言葉を読む（なければ undefined）。
 * localStorage が使えないとき（プライベートブラウズなど）も undefined になり、毎回はじめての人として入る
 */
export function loadToken(): string | undefined {
  try {
    const token = localStorage.getItem(STORAGE_KEY);
    return isSaveToken(token) ? token : undefined;
  } catch {
    return undefined;
  }
}

/** server が発行した合言葉を端末に保存する */
export function storeToken(token: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, token);
  } catch {
    console.warn("[network] 合言葉を端末に保存できませんでした");
  }
}
