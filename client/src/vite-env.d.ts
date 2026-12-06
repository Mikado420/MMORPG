/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 接続先のサーバー（例：wss://mmorpg-server.xxx.workers.dev）。GitHub Pages の公開時に渡す */
  readonly VITE_SERVER_URL?: string;
}
