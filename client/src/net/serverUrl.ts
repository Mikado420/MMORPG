import { SERVER_PORT } from "@mmorpg/shared";

/**
 * 接続先のサーバーを決める。見つからなければ null（1人で動かす）。
 * 1. URL の ?server=（例：?server=wss://xxx.onrender.com）
 * 2. ビルド時の環境変数 VITE_SERVER_URL（GitHub Pages ではリポジトリの変数 SERVER_URL）
 * 3. 開発中（npm run dev）は同じ端末の server
 */
export function resolveServerUrl(): string | null {
  const fromQuery = new URLSearchParams(window.location.search).get("server");
  if (fromQuery) return normalize(fromQuery);

  const fromEnv = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (fromEnv) return normalize(fromEnv);

  if (import.meta.env.DEV) return `ws://${window.location.hostname}:${SERVER_PORT}`;
  return null;
}

/** 「xxx.onrender.com」のように方式が省かれていたら補う */
function normalize(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (/^(wss?|https?):\/\//.test(trimmed)) return trimmed;
  const secure = window.location.protocol === "https:";
  return `${secure ? "wss" : "ws"}://${trimmed}`;
}
