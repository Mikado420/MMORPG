import {
  CAVE_ENTRANCE_X,
  CAVE_ENTRANCE_Z,
  CLOSE_CODE_REPLACED,
  TRANSFER_MAX_FAILS,
  TRANSFER_PATH,
  normalizeTransferCode,
  type TransferResult,
} from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { TestClient, caveUrl, httpUrl, useLocalWorker, waitFor } from "../test/testClient.js";

// wrangler で Worker をローカルに起動し、引き継ぎコードの発行・引き継ぎ・再発行・回数の制限を確かめる

useLocalWorker();

let sourceCount = 0;
/** テストごとに別の接続元にする（回数の制限が、ほかのテストに響かないように） */
const newSource = () => `test-${++sourceCount}-${Math.random()}`;

/** 引き継ぎの受付にコードを送る */
async function redeem(code: unknown, source: string): Promise<TransferResult> {
  const res = await fetch(httpUrl(TRANSFER_PATH), {
    method: "POST",
    headers: { "content-type": "text/plain", "x-test-source": source },
    body: JSON.stringify({ code }),
  });
  expect(res.headers.get("access-control-allow-origin")).toBe("*");
  return (await res.json()) as TransferResult;
}

/** 引き継ぎコードを発行してもらう */
async function issue(client: TestClient): Promise<string> {
  client.transferCode = null;
  client.sendRaw({ type: "issueTransfer" });
  await waitFor(() => client.transferCode !== null);
  const msg = client.transferCode!;
  if (!msg.ok) throw new Error("発行できませんでした");
  return msg.code;
}

describe("引き継ぎコード", () => {
  it("発行したコードを別の端末で使うと、同じキャラで入れる（前の端末の接続は切れる）", async () => {
    const pc = await TestClient.connect();
    pc.sendRaw({ type: "rename", name: "引き継ぎ剣士" });
    pc.give("slime_jelly", 3);
    await waitFor(() => pc.count("slime_jelly") === 3 && pc.names.get(pc.id) === "引き継ぎ剣士");
    const code = await issue(pc);
    expect(normalizeTransferCode(code)).toBe(code);

    const result = await redeem(code, newSource());
    expect(result).toEqual({ ok: true, token: pc.token });
    const phone = await TestClient.connect(result.ok ? result.token : undefined);
    await waitFor(() => phone.inventory !== null);
    expect(phone.name).toBe("引き継ぎ剣士");
    expect(phone.count("slime_jelly")).toBe(3);
    await waitFor(() => pc.closed);
    expect(pc.closeCode).toBe(CLOSE_CODE_REPLACED);

    // コードは再発行するまで何度でも使える（PC に戻るときなど）
    expect(await redeem(code, newSource())).toEqual({ ok: true, token: pc.token });
    await phone.close();
  });

  it("再発行すると、古いコードは使えなくなる", async () => {
    const a = await TestClient.connect();
    const old = await issue(a);
    const fresh = await issue(a);
    expect(fresh).not.toBe(old);
    const source = newSource();
    expect(await redeem(old, source)).toEqual({ ok: false, reason: "wrong" });
    expect(await redeem(fresh, source)).toEqual({ ok: true, token: a.token });
    await a.close();
  });

  it("間違ったコードを何度も試すと、しばらく受け付けない。形の違うコードは数えない", async () => {
    const a = await TestClient.connect();
    const code = await issue(a);
    const source = newSource();
    expect(await redeem("12", source)).toEqual({ ok: false, reason: "invalid" });
    expect(await redeem(null, source)).toEqual({ ok: false, reason: "invalid" });
    for (let i = 0; i < TRANSFER_MAX_FAILS; i++) {
      expect(await redeem("ZZZZ-ZZZZ-ZZZZ", source)).toEqual({ ok: false, reason: "wrong" });
    }
    expect(await redeem(code, source)).toEqual({ ok: false, reason: "locked" });
    expect(await redeem(code, newSource())).toEqual({ ok: true, token: a.token });
    await a.close();
  });

  it("POST 以外は受け付けない", async () => {
    const res = await fetch(httpUrl(TRANSFER_PATH));
    expect(res.status).toBe(405);
    const pre = await fetch(httpUrl(TRANSFER_PATH), { method: "OPTIONS" });
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("洞窟の中でも発行でき、そのコードで外の部屋に入れる", async () => {
    const a = await TestClient.connect();
    await a.teleport(CAVE_ENTRANCE_X, CAVE_ENTRANCE_Z - 2);
    a.sendRaw({ type: "enterCave" });
    await waitFor(() => a.caveEnter !== null && a.closed);
    expect(a.caveEnter).toMatchObject({ ok: true });
    const cave = (a.caveEnter as { cave: string }).cave;
    const c = await TestClient.connect(a.token, caveUrl(cave));
    const code = await issue(c);
    expect(await redeem(code, newSource())).toEqual({ ok: true, token: a.token });
    await c.close();
  });
});
