import { CLOSE_CODE_REPLACED, PLAYER_NAME_PREFIX, isSaveToken } from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { TestClient, sleep, useLocalWorker, waitFor } from "../test/testClient.js";

// wrangler で Worker（Durable Object と、その SQLite の保存領域）をローカルに起動し、
// 合言葉で同じキャラを呼び出せること、同じ合言葉で2つ入ったときの動きを確かめる

useLocalWorker();

describe("進み具合の保存（合言葉）", () => {
  it("はじめての接続で合言葉と名前が発行され、同じ合言葉で入り直すと同じキャラになる", async () => {
    const a = await TestClient.connect();
    expect(isSaveToken(a.token)).toBe(true);
    expect(a.name).toMatch(new RegExp(`^${PLAYER_NAME_PREFIX}\\d{4}$`));
    await waitFor(() => a.names.get(a.id) === a.name);

    // 名前を変えると、全員の名前の一覧に入る
    a.sendRaw({ type: "rename", name: "  旅の剣士  " });
    await waitFor(() => a.names.get(a.id) === "旅の剣士");
    await a.close();

    // 同じ合言葉で入り直すと、変えた名前のまま（保存領域から読み込んでいる）
    const again = await TestClient.connect(a.token);
    expect(again.token).toBe(a.token);
    expect(again.name).toBe("旅の剣士");
    expect(again.id).not.toBe(a.id);
    await again.close();
  });

  it("鍛冶を頼む（通信）。親方から遠いと始められず、始めていない成績は受け付けない。保存に生産とレシピ書の枠がある", async () => {
    const a = await TestClient.connect();
    await waitFor(() => a.equipment !== null);
    expect(a.equipment!.smithing).toEqual({ level: 1, exp: 0 });
    // 最初から使えるのは、剣士の武器と防具に加えて、ほかの職業の銅・猪牙の武器（Z1）
    expect(a.equipment!.recipes.slice(0, 4)).toEqual(["copper_sword", "leather_armor", "tusk_sword", "hide_armor"]);
    expect(a.equipment!.recipes).toContain("copper_bow");
    expect(a.equipment!.recipes).not.toContain("horn_sword");

    a.sendRaw({ type: "craftStart", recipe: "copper_sword", count: 1 });
    await waitFor(() => a.craftStarted !== null);
    expect(a.craftStarted).toMatchObject({ ok: false, reason: "far" });

    a.sendRaw({ type: "craftFinish", scores: [100, 100, 100, 100] });
    await waitFor(() => a.craftResult !== null);
    expect(a.craftResult).toMatchObject({ ok: false, reason: "no_session" });
    await a.close();
  });

  it("使えない名前は受け付けない", async () => {
    const a = await TestClient.connect();
    const before = a.name;
    a.sendRaw({ type: "rename", name: "   " });
    a.sendRaw({ type: "rename", name: "長".repeat(13) });
    a.sendRaw({ type: "rename", name: 123 });
    await sleep(300);
    expect(a.names.get(a.id)).toBe(before);
    await a.close();

    const again = await TestClient.connect(a.token);
    expect(again.name).toBe(before);
    await again.close();
  });

  it("知らない合言葉・おかしな合言葉なら、新しい合言葉を発行する", async () => {
    const forged = "A".repeat(32);
    const a = await TestClient.connect(forged);
    expect(a.token).not.toBe(forged);
    expect(isSaveToken(a.token)).toBe(true);
    const b = await TestClient.connect("短い");
    expect(isSaveToken(b.token)).toBe(true);
    expect(b.token).not.toBe(a.token);
    await a.close();
    await b.close();
  });

  it("同じ合言葉で2つ同時に入ると、古い接続が切られ、新しい接続が記録を引き継ぐ", async () => {
    const first = await TestClient.connect();
    first.sendRaw({ type: "rename", name: "二重ログイン" });
    await waitFor(() => first.names.get(first.id) === "二重ログイン");

    const second = await TestClient.connect(first.token);
    // 古い接続は「入れ替わった」理由で切られる
    await waitFor(() => first.closed);
    expect(first.closeCode).toBe(CLOSE_CODE_REPLACED);
    // 新しい接続は同じ名前で入り、部屋には1人ぶんだけいる
    expect(second.name).toBe("二重ログイン");
    await waitFor(() => second.names.get(second.id) === "二重ログイン" && !second.names.has(first.id));
    await waitFor(() => !second.players.has(first.id));

    // 新しい接続はそのまま動ける
    second.sendInputs(1, 3, 1, 0);
    await waitFor(() => second.see(second.id)?.lastSeq === 3);
    await second.close();
  });

  it("石碑（通信）。入ると王都の石碑だけを知っていて、知らない石碑・遠い所からは移れない", async () => {
    const a = await TestClient.connect();
    await waitFor(() => a.steles !== null);
    expect(a.steles).toEqual({ type: "steles", known: ["capital"], bosses: [], found: [] });
    a.sendRaw({ type: "warp", to: "farm" });
    await waitFor(() => a.warpResult !== null);
    expect(a.warpResult).toEqual({ type: "warpResult", ok: false, reason: "unknown" });
    a.warpResult = null;
    a.sendRaw({ type: "warp", to: "capital" });
    await waitFor(() => a.warpResult !== null);
    expect(a.warpResult).toMatchObject({ ok: false });
    await a.close();
  });

  it("hello を送るまでは部屋に入らない", async () => {
    const watcher = await TestClient.connect();
    const ws = new WebSocket(watcher.endpointUrl);
    await new Promise<void>((resolve) => ws.addEventListener("open", () => resolve(), { once: true }));
    ws.send(JSON.stringify({ type: "input", inputs: [{ seq: 1, mx: 1, mz: 0, dodge: false }] }));
    await sleep(300);
    expect(watcher.players.size).toBe(1);
    ws.close();
    await watcher.close();
  });

  it("装備を外す・着ける・強化を頼む（通信）。外した状態は保存され、強化は親方の近くでだけできる", async () => {
    const a = await TestClient.connect();
    await waitFor(() => a.equipment !== null);
    expect(a.equipment!.equipment.weapon).toMatchObject({ id: "wood_sword", plus: 0 });

    a.sendRaw({ type: "unequip", slot: "weapon" });
    await waitFor(() => a.equipment!.equipment.weapon === null);
    expect(a.equipment!.gear).toHaveLength(1);

    // 入室した場所は親方から遠い
    a.sendRaw({ type: "enhance", slot: "armor" });
    await waitFor(() => a.enhanceResult !== null);
    expect(a.enhanceResult).toMatchObject({ ok: false, reason: "far", slot: "armor" });
    await a.close();

    // 外したままの状態で保存されている
    const again = await TestClient.connect(a.token);
    await waitFor(() => again.equipment !== null);
    expect(again.equipment!.equipment.weapon).toBeNull();
    expect(again.equipment!.gear).toEqual([{ id: "wood_sword", quality: 1, plus: 0 }]);
    again.sendRaw({ type: "equip", index: 0 });
    await waitFor(() => again.equipment!.equipment.weapon !== null);
    expect(again.equipment!.gear).toEqual([]);
    await again.close();
  });
});
