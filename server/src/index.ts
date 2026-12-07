import { CAVE_PATH, TEST_RESTART_PATH, TRANSFER_PATH, WORLD_ROOM_NAME, WS_PATH, isCaveId } from "@mmorpg/shared";
import type { RoomEnv } from "./env";
import { restartForTest } from "./testRestart";
import { handleTransfer } from "./transferRoute";

export { WorldRoom } from "./WorldRoom";
export { CaveRoom } from "./CaveRoom";

/**
 * Cloudflare Worker の入口。
 * - /ws：第1大陸の部屋（Durable Object）へ WebSocket をつなぐ
 * - /cave?id=洞窟の番号：その洞窟の部屋（入った人たちごとの Durable Object）へ WebSocket をつなぐ
 * - /transfer：引き継ぎコードから、そのキャラの合言葉を受け取る（server/src/transferRoute.ts）
 * - それ以外：動いているかの確認用に「OK」を返す
 */
export default {
  async fetch(request: Request, env: RoomEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === WS_PATH) {
      // 名前が同じなら、世界中どこからでも同じ部屋（Durable Object）につながる
      const room = env.WORLD_ROOM.get(env.WORLD_ROOM.idFromName(WORLD_ROOM_NAME));
      return room.fetch(request);
    }
    if (url.pathname === CAVE_PATH) {
      const id = url.searchParams.get("id");
      if (!isCaveId(id)) return new Response("洞窟の番号が違います", { status: 400 });
      return env.CAVE_ROOM.get(env.CAVE_ROOM.idFromName(id)).fetch(request);
    }
    if (url.pathname === TEST_RESTART_PATH && env.TEST_HOOKS === "1") return restartForTest(url, env);
    if (url.pathname === TRANSFER_PATH) return handleTransfer(request, env);
    return new Response("OK", { headers: { "content-type": "text/plain; charset=utf-8" } });
  },
} satisfies ExportedHandler<RoomEnv>;
