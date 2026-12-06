import { SERVER_PORT } from "@mmorpg/shared";

/**
 * 接続先のサーバーを決める。見つからなければ null（1人で動かす）。
 * 1. URL の ?server=（例：?server=wss://mmorpg-server.xxx.workers.dev）
 * 2. ビルド時の環境変数 VITE_SERVER_URL（GitHub Pages の公開時に、公開した server の URL が渡される）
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

/** 「xxx.workers.dev」のように方式が省かれていたら補い、https は wss に直す */
function normalize(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (/^wss?:\/\//.test(trimmed)) return trimmed;
  if (/^https?:\/\//.test(trimmed)) return trimmed.replace(/^http/, "ws");
  const secure = window.location.protocol === "https:";
  return `${secure ? "wss" : "ws"}://${trimmed}`;
}
