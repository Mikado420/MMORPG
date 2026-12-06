import {
  CAVE_ENTRANCE_X,
  CAVE_ENTRANCE_Z,
  CAVE_EXIT_X,
  CAVE_EXIT_Z,
  CAVE_RETURN_X,
  CAVE_RETURN_Z,
  CLOSE_CODE_CAVE_DENIED,
  CLOSE_CODE_REPLACED,
  CLOSE_CODE_TO_CAVE,
  SPAWN_RADIUS,
  SPAWN_X,
  SPAWN_Z,
  caveScale,
  enemyStats,
} from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { TestClient, caveUrl, useLocalWorker, waitFor } from "../test/testClient.js";

// wrangler で Worker（外の部屋と洞窟の部屋の Durable Object）をローカルに起動し、
// 洞窟に入る・出るときに、記録が正しく受け渡されることを確かめる

useLocalWorker();

/** 外の部屋で洞窟の入口へ移り、洞窟に入る。入った洞窟の番号を返す（外の部屋の接続は切れる） */
async function enterCave(world: TestClient): Promise<string> {
  await world.teleport(CAVE_ENTRANCE_X, CAVE_ENTRANCE_Z - 2);
  world.sendRaw({ type: "enterCave" });
  await waitFor(() => world.caveEnter !== null && world.closed);
  expect(world.caveEnter).toMatchObject({ ok: true });
  expect(world.closeCode).toBe(CLOSE_CODE_TO_CAVE);
  return (world.caveEnter as { cave: string }).cave;
}

/** 洞窟の出口へ移って外に出る（記録を返し終わると知らせが届き、接続が切れる） */
async function leaveCave(cave: TestClient): Promise<void> {
  await cave.teleport(CAVE_EXIT_X, CAVE_EXIT_Z + 1);
  cave.sendRaw({ type: "leaveCave" });
  await waitFor(() => cave.caveLeave !== null && cave.closed);
  expect(cave.caveLeave).toEqual({ type: "caveLeave", ok: true });
}

describe("ゴブリンの洞窟（別の Durable Object）", () => {
  it("ソロで洞窟に入ると記録が引き継がれ、出口から出ると洞窟で得たものを持って入口の前に戻る", async () => {
    const a = await TestClient.connect();
    a.give("slime_jelly", 2);
    await waitFor(() => a.count("slime_jelly") === 2);
    const cave = await enterCave(a);

    const c = await TestClient.connect(a.token, caveUrl(cave));
    await waitFor(() => c.inventory !== null && c.equipment !== null && c.cave !== null);
    expect(c.name).toBe(a.name);
    expect(c.count("slime_jelly")).toBe(2);
    expect(c.cave).toEqual({ type: "cave", cleared: false, opened: false });
    // 洞窟の敵が見え、1人のときの強さ
    await waitFor(() => c.enemies.some((e) => e.kind === "goblin"));
    const goblin = c.enemies.find((e) => e.kind === "goblin")!;
    expect(goblin.maxHp).toBe(enemyStats("goblin", goblin.level).maxHp);

    // 洞窟で手に入れたもの
    c.give("crude_iron", 3);
    await waitFor(() => c.count("crude_iron") === 3);
    await leaveCave(c);

    const back = await TestClient.connect(a.token);
    await waitFor(() => back.inventory !== null);
    expect(back.count("crude_iron")).toBe(3);
    expect(back.count("slime_jelly")).toBe(2);
    const me = back.see(back.id)!;
    expect(Math.hypot(me.x - CAVE_RETURN_X, me.z - CAVE_RETURN_Z)).toBeLessThan(0.01);
    await back.close();
  });

  it("2人で入ると同じ洞窟で一緒に戦え、敵の強さは2人ぶん。あとから来た人は別の洞窟", async () => {
    const a = await TestClient.connect();
    const b = await TestClient.connect();
    await b.teleport(CAVE_ENTRANCE_X + 3, CAVE_ENTRANCE_Z - 3);
    const caveA = await enterCave(a);
    const caveB = await enterCave(b);
    expect(caveB).toBe(caveA);

    const ca = await TestClient.connect(a.token, caveUrl(caveA));
    const cb = await TestClient.connect(b.token, caveUrl(caveB));
    await waitFor(() => ca.see(cb.id) !== undefined && cb.see(ca.id) !== undefined);
    const two = caveScale(2);
    await waitFor(() => {
      const g = cb.enemies.find((e) => e.kind === "goblin");
      return !!g && g.maxHp === Math.round(enemyStats("goblin", g.level).maxHp * two.hp);
    });
    // 同じ敵を2人とも見ている
    const id = ca.enemies.find((e) => e.kind === "goblin")!.id;
    expect(cb.enemies.some((e) => e.id === id)).toBe(true);

    // 入口のそばにいなかった人は、別の洞窟になる
    const c = await TestClient.connect();
    const caveC = await enterCave(c);
    expect(caveC).not.toBe(caveA);
    await ca.close();
    await cb.close();
    // c は洞窟につながずに外へ戻る（預けたままでも、外の部屋が取り戻す）
    const cBack = await TestClient.connect(c.token);
    await waitFor(() => cBack.inventory !== null);
    await cBack.close();
  });

  it("洞窟にいる間に同じ合言葉で外に入ると、洞窟から出され、洞窟での記録を引き継ぐ（巻き戻らない）", async () => {
    const a = await TestClient.connect();
    const cave = await enterCave(a);
    const c = await TestClient.connect(a.token, caveUrl(cave));
    c.give("beast_fang", 5);
    await waitFor(() => c.count("beast_fang") === 5);

    const w = await TestClient.connect(a.token);
    await waitFor(() => c.closed && w.inventory !== null);
    expect(c.closeCode).toBe(CLOSE_CODE_REPLACED);
    expect(w.count("beast_fang")).toBe(5);
    // 洞窟から出てきたのではないので、王都に立つ
    const me = w.see(w.id)!;
    expect(Math.hypot(me.x - SPAWN_X, me.z - SPAWN_Z)).toBeLessThanOrEqual(SPAWN_RADIUS);
    // その洞窟には、もう入れない（記録は外の部屋に戻った）
    const again = await TestClient.open(caveUrl(cave));
    again.sendRaw({ type: "hello", token: a.token });
    await waitFor(() => again.caveDenied && again.closed);
    expect(again.closeCode).toBe(CLOSE_CODE_CAVE_DENIED);
    await w.close();
  });

  it("洞窟で接続が切れると記録は外に返り、誰もいなくなった洞窟は片付けられる（仲間も次は新しい洞窟）", async () => {
    const a = await TestClient.connect();
    const b = await TestClient.connect();
    await b.teleport(CAVE_ENTRANCE_X + 3, CAVE_ENTRANCE_Z - 3);
    const cave = await enterCave(a);
    const c = await TestClient.connect(a.token, caveUrl(cave));
    c.give("hard_hide", 4);
    await waitFor(() => c.count("hard_hide") === 4);
    await leaveCave(c);

    // 片付けた洞窟には、開いたときにそばにいた仲間も入れない
    const caveB = await enterCave(b);
    expect(caveB).not.toBe(cave);

    // 洞窟で切れた人は、外の部屋で記録を取り戻す
    const cb = await TestClient.connect(b.token, caveUrl(caveB));
    cb.give("boar_meat", 1);
    await waitFor(() => cb.count("boar_meat") === 1);
    await cb.close();
    const bBack = await TestClient.connect(b.token);
    await waitFor(() => bBack.inventory !== null);
    expect(bBack.count("boar_meat")).toBe(1);
    await bBack.close();
    const aBack = await TestClient.connect(a.token);
    await waitFor(() => aBack.inventory !== null);
    expect(aBack.count("hard_hide")).toBe(4);
    await aBack.close();
  });

  it("預けられていない洞窟や、おかしな番号には入れない", async () => {
    const a = await TestClient.connect();
    const stray = await TestClient.open(caveUrl(crypto.randomUUID()));
    stray.sendRaw({ type: "hello", token: a.token });
    await waitFor(() => stray.caveDenied && stray.closed);
    expect(stray.closeCode).toBe(CLOSE_CODE_CAVE_DENIED);
    await expect(TestClient.open(caveUrl("../world"))).rejects.toThrow();
    // 入口から遠いと入れない
    a.sendRaw({ type: "enterCave" });
    await waitFor(() => a.caveEnter !== null);
    expect(a.caveEnter).toEqual({ type: "caveEnter", ok: false, reason: "far" });
    await a.close();
  });
});
