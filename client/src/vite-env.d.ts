/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 接続先のサーバー（例：wss://xxx.onrender.com）。GitHub Pages の公開時に渡す */
  readonly VITE_SERVER_URL?: string;
}
