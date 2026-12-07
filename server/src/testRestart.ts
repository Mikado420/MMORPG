import { WORLD_ROOM_NAME, isCaveId } from "@mmorpg/shared";
import type { RoomEnv } from "./env";

/**
 * 部屋（Durable Object）を作り直させる（?room=world、または ?room=cave&id=洞窟の番号）。メモリの中身と接続が消え、保存領域だけが残る
 * （公開している server では、TEST_HOOKS がないので呼ばれない）
 */
export async function restartForTest(url: URL, env: RoomEnv): Promise<Response> {
  try {
    if (url.searchParams.get("room") === "world") {
      await env.WORLD_ROOM.get(env.WORLD_ROOM.idFromName(WORLD_ROOM_NAME)).testRestart();
    } else {
      const id = url.searchParams.get("id");
      if (!isCaveId(id)) return new Response("洞窟の番号が違います", { status: 400 });
      await env.CAVE_ROOM.get(env.CAVE_ROOM.idFromName(id)).testRestart();
    }
  } catch {
    // abort すると、呼び出しは必ず失敗する
  }
  return new Response("restarted");
}
