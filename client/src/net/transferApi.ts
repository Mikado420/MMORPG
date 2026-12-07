import { TRANSFER_PATH, type TransferResult } from "@mmorpg/shared";

/**
 * 引き継ぎコードを server に送り、そのキャラの合言葉を受け取る。
 * serverUrl は WebSocket の接続先（ws:// か wss://）。つながらなければ null
 */
export async function redeemTransfer(serverUrl: string, code: string): Promise<TransferResult | null> {
  const url = `${serverUrl.replace(/^ws/, "http")}${TRANSFER_PATH}`;
  try {
    // text/plain にして、事前の問い合わせ（CORS の preflight）を省く
    const res = await fetch(url, { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify({ code }) });
    if (!res.ok) return null;
    const data = (await res.json()) as TransferResult;
    return typeof data?.ok === "boolean" ? data : null;
  } catch {
    return null;
  }
}
