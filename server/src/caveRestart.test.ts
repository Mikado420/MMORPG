import {
  CAVE_ENTRANCE_X,
  CAVE_ENTRANCE_Z,
  CAVE_EXIT_X,
  CAVE_EXIT_Z,
  CAVE_SAVE_INTERVAL_MS,
  CLOSE_CODE_CAVE_DENIED,
  CLOSE_CODE_TO_CAVE,
} from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { TestClient, caveUrl, restartRoom, sleep, useLocalWorker, waitFor } from "../test/testClient.js";

// 洞窟の中・外の部屋の更新や再起動（Durable Object が作り直される）が起きても、
// 記録が消えたり増えたりしないことを確かめる（restartRoom は、メモリと接続を捨てさせる）

useLocalWorker();

async function enterCave(world: TestClient): Promise<string> {
  await world.teleport(CAVE_ENTRANCE_X, CAVE_ENTRANCE_Z - 2);
  world.sendRaw({ type: "enterCave" });
  await waitFor(() => world.caveEnter !== null && world.closed);
  expect(world.closeCode).toBe(CLOSE_CODE_TO_CAVE);
  return (world.caveEnter as { cave: string }).cave;
}

/** 洞窟に入って、洞窟の接続を返す */
async function intoCave(world: TestClient): Promise<{ cave: string; c: TestClient }> {
  const cave = await enterCave(world);
  const c = await TestClient.connect(world.token, caveUrl(cave));
  await waitFor(() => c.inventory !== null);
  return { cave, c };
}

/** 外の部屋に入り直して、持ち物が届くまで待つ */
async function backToWorld(token: string): Promise<TestClient> {
  const w = await TestClient.connect(token);
  await waitFor(() => w.inventory !== null);
  return w;
}

/** 洞窟の中の変化が、外の部屋に保存されるのを待つ */
const saved = () => sleep(CAVE_SAVE_INTERVAL_MS + 700);

describe("洞窟の中で洞窟の部屋が再起動したとき", () => {
  it("保存したぶんは失われず、増えもしない。同じ洞窟には二度と入れず、仲間も新しい洞窟になる", async () => {
    const a = await TestClient.connect();
    const b = await TestClient.connect();
    a.give("slime_jelly", 2);
    await waitFor(() => a.count("slime_jelly") === 2);
    await b.teleport(CAVE_ENTRANCE_X + 3, CAVE_ENTRANCE_Z - 3);
    const { cave, c } = await intoCave(a);
    // 洞窟で手に入れて、保存されたあとに再起動する
    c.give("crude_iron", 3);
    await waitFor(() => c.count("crude_iron") === 3);
    await saved();
    await restartRoom(cave);
    await waitFor(() => c.closed);

    // 外に戻ると、洞窟の中の記録がそのまま（2つと3つ。二重にならない）
    const w = await backToWorld(a.token);
    expect(w.count("slime_jelly")).toBe(2);
    expect(w.count("crude_iron")).toBe(3);
    expect(w.name).toBe(a.name);
    await w.close();

    // 作り直された洞窟には、預けていなくても・預けていても入れない（宝箱がもう一度開くのを防ぐ）
    const again = await TestClient.open(caveUrl(cave));
    again.sendRaw({ type: "hello", token: a.token });
    await waitFor(() => again.caveDenied && again.closed);
    expect(again.closeCode).toBe(CLOSE_CODE_CAVE_DENIED);

    // 開いたときにそばにいた仲間も、新しい洞窟に入る
    const caveB = await enterCave(b);
    expect(caveB).not.toBe(cave);
    const cb = await TestClient.connect(b.token, caveUrl(caveB));
    await waitFor(() => cb.inventory !== null);
    await cb.close();
  });

  it("再起動のあとで洞窟につなぎ直そうとしても、記録を二重に受け取れない（外の部屋に入るまでは預けたまま）", async () => {
    const a = await TestClient.connect();
    const { cave, c } = await intoCave(a);
    c.give("beast_fang", 4);
    await waitFor(() => c.count("beast_fang") === 4);
    await saved();
    await restartRoom(cave);
    await waitFor(() => c.closed);
    // 何度つなぎ直しても洞窟には入れない
    for (let i = 0; i < 2; i++) {
      const again = await TestClient.open(caveUrl(cave));
      again.sendRaw({ type: "hello", token: a.token });
      await waitFor(() => again.caveDenied && again.closed);
    }
    const w = await backToWorld(a.token);
    expect(w.count("beast_fang")).toBe(4);
    // 外の部屋が持ち主に戻ったので、その洞窟から古い記録が書き込まれることもない
    await sleep(1500);
    await w.close();
    const w2 = await backToWorld(a.token);
    expect(w2.count("beast_fang")).toBe(4);
    await w2.close();
  });

  it("保存の前に再起動しても、増えない（前の保存まで戻るだけ）。出口から出た人は影響を受けない", async () => {
    const a = await TestClient.connect();
    const { cave, c } = await intoCave(a);
    c.give("hard_hide", 2);
    await waitFor(() => c.count("hard_hide") === 2);
    await saved();
    c.give("hard_hide", 5);
    await waitFor(() => c.count("hard_hide") === 7);
    await restartRoom(cave);
    await waitFor(() => c.closed);
    const w = await backToWorld(a.token);
    // 7 でも 2 でもよい（保存が間に合ったかどうか）。9 など、増えることはない
    expect([2, 7]).toContain(w.count("hard_hide"));
    await w.close();

    // 出口から出たあとの再起動
    const x = await TestClient.connect();
    const { cave: caveX, c: cx } = await intoCave(x);
    cx.give("boar_meat", 3);
    await waitFor(() => cx.count("boar_meat") === 3);
    await cx.teleport(CAVE_EXIT_X, CAVE_EXIT_Z + 1);
    cx.sendRaw({ type: "leaveCave" });
    await waitFor(() => cx.caveLeave !== null && cx.closed);
    await restartRoom(caveX);
    const xw = await backToWorld(x.token);
    expect(xw.count("boar_meat")).toBe(3);
    await xw.close();
  });
});

describe("洞窟の中で外の部屋が再起動したとき", () => {
  it("洞窟の中の記録は届き直して保存され、出口から出ても増えも消えもしない", async () => {
    const a = await TestClient.connect();
    a.give("slime_jelly", 1);
    await waitFor(() => a.count("slime_jelly") === 1);
    const { c } = await intoCave(a);
    c.give("crude_iron", 2);
    await waitFor(() => c.count("crude_iron") === 2);
    await saved();
    await restartRoom();
    // 外の部屋が作り直されたあとに洞窟で手に入れたものも、外の部屋に届く
    c.give("crude_iron", 4);
    await waitFor(() => c.count("crude_iron") === 6);
    await c.teleport(CAVE_EXIT_X, CAVE_EXIT_Z + 1);
    c.sendRaw({ type: "leaveCave" });
    await waitFor(() => c.caveLeave !== null && c.closed, 15000);
    expect(c.caveLeave).toEqual({ type: "caveLeave", ok: true });
    const w = await backToWorld(a.token);
    expect(w.count("slime_jelly")).toBe(1);
    expect(w.count("crude_iron")).toBe(6);
    await w.close();
  });

  it("洞窟の中で外の部屋が再起動したあとに、洞窟の接続が切れても記録を返せる", async () => {
    const a = await TestClient.connect();
    const { c } = await intoCave(a);
    await restartRoom();
    c.give("beast_fang", 3);
    await waitFor(() => c.count("beast_fang") === 3);
    await c.close();
    await sleep(500);
    const w = await backToWorld(a.token);
    expect(w.count("beast_fang")).toBe(3);
    await w.close();
  });
});
