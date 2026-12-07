import { TRANSFER_BODY_MAX, WORLD_ROOM_NAME, type TransferResult } from "@mmorpg/shared";
import type { RoomEnv } from "./env";

/**
 * 別の場所（GitHub Pages）の画面から呼ぶので、どこからでも受け付ける。
 * Cookie などは使わず、コードを知っている人にだけ合言葉を返す
 */
const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

/** テストのときだけ、接続元の代わりに使う見出し（回数の制限を、接続元ごとに確かめるため） */
const TEST_SOURCE_HEADER = "x-test-source";

function json(body: TransferResult | { error: string }, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS },
  });
}

/**
 * 引き継ぎの受付（POST。本文は { "code": "..." }）。コードが合えば、そのキャラの合言葉を返す。
 * 間違えた回数は、接続元（Cloudflare が付ける CF-Connecting-IP）ごとに外の部屋が数える
 */
export async function handleTransfer(request: Request, env: RoomEnv): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (request.method !== "POST") return json({ error: "POST で送ってください" }, 405);
  const text = await request.text();
  if (text.length > TRANSFER_BODY_MAX) return json({ ok: false, reason: "invalid" });
  let code: unknown = null;
  try {
    const body = JSON.parse(text) as unknown;
    if (typeof body === "object" && body !== null) code = (body as { code?: unknown }).code;
  } catch {
    // 読めない本文は、形の違うコードとして扱う
  }
  const testSource = env.TEST_HOOKS === "1" ? request.headers.get(TEST_SOURCE_HEADER) : null;
  const source = testSource ?? request.headers.get("cf-connecting-ip") ?? "unknown";
  const room = env.WORLD_ROOM.get(env.WORLD_ROOM.idFromName(WORLD_ROOM_NAME));
  return json(await room.redeemTransfer(code, source));
}
