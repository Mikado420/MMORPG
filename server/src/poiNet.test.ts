import { POIS, SELL_PRICES, shopSpot } from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { TestClient, sleep, useLocalWorker, waitFor } from "../test/testClient.js";

// wrangler で Worker をローカルに起動し、宝箱・採取・店の通信と、保存（入り直しても残る）を確かめる

useLocalWorker();

const CHEST = POIS.find((p) => p.id === "chest_450_445")!;
const HERB = POIS.find((p) => p.id === "gather_290_700")!;
const MARKET = shopSpot("market");

describe("宝箱・採取・店（通信）", () => {
  it("宝箱を開けるとゴールドと中身が手に入り、入り直しても二度と開けられない（人ごとに記録）", async () => {
    const a = await TestClient.connect();
    await waitFor(() => a.inventory !== null && a.poiState !== null);
    expect(a.gold).toBe(0);
    expect(a.poiState).toMatchObject({ opened: [], cooldowns: {}, bless: 0 });

    // 遠いと開けられない
    a.sendRaw({ type: "poiUse", poi: CHEST.id });
    await waitFor(() => a.poiResult !== null);
    expect(a.poiResult).toMatchObject({ ok: false, reason: "far" });
    a.poiResult = null;

    await a.teleport(CHEST.x, CHEST.z);
    a.sendRaw({ type: "poiUse", poi: CHEST.id });
    await waitFor(() => a.poiResult !== null);
    expect(a.poiResult).toMatchObject({ ok: true, kind: "chest", gold: 120, items: [{ item: "potion", count: 2 }] });
    await waitFor(() => a.gold === 120 && a.count("potion") === 2);
    await waitFor(() => a.poiState!.opened.length === 1);
    expect(a.poiState!.opened).toEqual([CHEST.id]);
    await a.close();

    // 入り直しても、ゴールドは残り、宝箱は開けたまま
    const again = await TestClient.connect(a.token);
    await waitFor(() => again.inventory !== null && again.poiState !== null);
    expect(again.gold).toBe(120);
    expect(again.poiState!.opened).toEqual([CHEST.id]);
    await again.teleport(CHEST.x, CHEST.z);
    again.sendRaw({ type: "poiUse", poi: CHEST.id });
    await waitFor(() => again.poiResult !== null);
    expect(again.poiResult).toMatchObject({ ok: false, reason: "opened" });
    expect(again.gold).toBe(120);
    await again.close();

    // 別の人は、同じ宝箱を開けられる
    const other = await TestClient.connect();
    await other.teleport(CHEST.x, CHEST.z);
    other.sendRaw({ type: "poiUse", poi: CHEST.id });
    await waitFor(() => other.poiResult !== null);
    expect(other.poiResult).toMatchObject({ ok: true, gold: 120 });
    await other.close();
  });

  it("採取：始めてすぐ終えると何も出ず、待ってから終えると採れる。採ったあとの待ち時間は入り直しても残る", async () => {
    const a = await TestClient.connect();
    await a.teleport(HERB.x, HERB.z);
    a.sendRaw({ type: "poiUse", poi: HERB.id });
    await waitFor(() => a.poiStarted !== null);
    expect(a.poiStarted).toMatchObject({ ok: true, kind: "gather" });
    const sec = (a.poiStarted as { sec: number }).sec;
    // 早すぎる
    a.sendRaw({ type: "poiFinish" });
    await waitFor(() => a.poiResult !== null);
    expect(a.poiResult).toMatchObject({ ok: false, reason: "too_fast" });
    a.poiResult = null;

    a.sendRaw({ type: "poiUse", poi: HERB.id });
    await sleep(sec * 1000 + 200);
    a.sendRaw({ type: "poiFinish" });
    await waitFor(() => a.poiResult !== null);
    expect(a.poiResult).toMatchObject({ ok: true, kind: "gather" });
    const got = (a.poiResult as unknown as { items: Array<{ item: string; count: number }> }).items[0]!;
    expect(got.item).toBe("herb");
    await waitFor(() => a.count("herb") === got.count);
    await waitFor(() => (a.poiState?.cooldowns[HERB.id] ?? 0) > 0);
    await a.close();

    const again = await TestClient.connect(a.token);
    await waitFor(() => again.poiState !== null);
    expect(again.poiState!.cooldowns[HERB.id]).toBeGreaterThan(0);
    await again.teleport(HERB.x, HERB.z);
    again.sendRaw({ type: "poiUse", poi: HERB.id });
    await waitFor(() => again.poiResult !== null);
    expect(again.poiResult).toMatchObject({ ok: false, reason: "cooldown" });
    await again.close();
  });

  it("店：遠いと売り買いできず、近くで素材を売ってポーションを買い、ポーションを使える。保存される", async () => {
    const a = await TestClient.connect();
    await waitFor(() => a.inventory !== null);
    a.give("herb", 4);
    await waitFor(() => a.count("herb") === 4);
    a.sendRaw({ type: "shopSell", item: "herb", count: 4 });
    await waitFor(() => a.shopResult !== null);
    expect(a.shopResult).toMatchObject({ ok: false, reason: "far" });
    a.shopResult = null;

    await a.teleport(MARKET.x, MARKET.z);
    a.sendRaw({ type: "shopSell", item: "herb", count: 4 });
    await waitFor(() => a.shopResult !== null);
    expect(a.shopResult).toMatchObject({ ok: true, action: "sell", gold: 4 * SELL_PRICES.herb, shop: "market" });
    await waitFor(() => a.gold === 4 * SELL_PRICES.herb && a.count("herb") === 0);
    a.shopResult = null;

    // お金が足りない
    a.sendRaw({ type: "shopBuy", item: "potion", count: 1 });
    await waitFor(() => a.shopResult !== null);
    expect(a.shopResult).toMatchObject({ ok: false, reason: "no_gold" });
    a.shopResult = null;

    a.sendRaw({ type: "test", op: "gold", amount: 100 });
    await waitFor(() => a.gold === 4 * SELL_PRICES.herb + 100);
    a.sendRaw({ type: "shopBuy", item: "potion", count: 2 });
    await waitFor(() => a.shopResult !== null);
    expect(a.shopResult).toMatchObject({ ok: true, action: "buy", item: "potion", count: 2 });
    await waitFor(() => a.count("potion") === 2);

    // HP が減っているときに使うと、回復する
    a.sendRaw({ type: "test", op: "hp", hp: 10 });
    await waitFor(() => a.see(a.id)!.hp === 10);
    a.sendRaw({ type: "useItem", item: "potion" });
    await waitFor(() => a.count("potion") === 1);
    await waitFor(() => a.see(a.id)!.hp > 10);
    const gold = a.gold;
    await a.close();

    const again = await TestClient.connect(a.token);
    await waitFor(() => again.inventory !== null);
    expect(again.gold).toBe(gold);
    expect(again.count("potion")).toBe(1);
    await again.close();
  });
});
