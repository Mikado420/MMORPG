import { WORLD_ROOM_NAME, WS_PATH } from "@mmorpg/shared";

export { WorldRoom } from "./WorldRoom";

/** wrangler.jsonc で結びつけたもの */
interface Env {
  WORLD_ROOM: DurableObjectNamespace;
}

/**
 * Cloudflare Worker の入口。
 * - /ws：第1大陸の部屋（Durable Object）へ WebSocket をつなぐ
 * - それ以外：動いているかの確認用に「OK」を返す
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === WS_PATH) {
      // 名前が同じなら、世界中どこからでも同じ部屋（Durable Object）につながる
      const room = env.WORLD_ROOM.get(env.WORLD_ROOM.idFromName(WORLD_ROOM_NAME));
      return room.fetch(request);
    }
    return new Response("OK", { headers: { "content-type": "text/plain; charset=utf-8" } });
  },
} satisfies ExportedHandler<Env>;
