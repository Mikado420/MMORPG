import { CAVE_ENTRANCE_X, CAVE_ENTRANCE_Z, CLOSE_CODE_TO_CAVE, DUNGEON_ENTRANCES, DUNGEON_LAYOUTS, dungeonOfCaveId, type DungeonId } from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { TestClient, caveUrl, useLocalWorker, waitFor } from "../test/testClient.js";

// wrangler で Worker を起動し、古樹の根元から D3 古樹の根の迷宮（洞窟と同じ仕組みの別の部屋）へ入り、
// マッシドキングを倒して帰り道の光から出るまでと、中ボスを倒した記録が外の部屋に戻っても残ることを確かめる

useLocalWorker();

const gate = DUNGEON_ENTRANCES.d3;
const d3 = DUNGEON_LAYOUTS.d3;

/** 外の部屋で (x, z) へ移り、そのダンジョンに入る。洞窟の部屋につないだ client を返す */
async function enter(world: TestClient, dungeon: DungeonId, x: number, z: number): Promise<TestClient> {
  await world.teleport(x, z);
  world.sendRaw({ type: "enterCave", dungeon });
  await waitFor(() => world.caveEnter !== null && world.closed);
  expect(world.caveEnter).toMatchObject({ ok: true });
  expect(world.closeCode).toBe(CLOSE_CODE_TO_CAVE);
  const cave = (world.caveEnter as unknown as { cave: string }).cave;
  expect(dungeonOfCaveId(cave)).toBe(dungeon);
  const c = await TestClient.connect(world.token, caveUrl(cave));
  await waitFor(() => c.inventory !== null && c.cave !== null);
  return c;
}

/** 中ボスのそばへ移って倒し、クリアの知らせを待つ */
async function beatBoss(c: TestClient, x: number, z: number): Promise<void> {
  await c.teleport(x, z);
  c.sendRaw({ type: "test", op: "kill", range: 30 });
  await waitFor(() => c.cave?.cleared === true);
}

describe("D3 古樹の根の迷宮（洞窟と同じ仕組みの別の部屋）", () => {
  it("古樹の根元から入り、マッシドキングを倒すと記録が残り、帰り道の光から出ると入口の前に立つ。記録はほかのダンジョンでも残っている", async () => {
    const a = await TestClient.connect();
    // 入口から遠い所では入れない
    a.sendRaw({ type: "enterCave", dungeon: "d3" });
    await waitFor(() => a.caveEnter !== null);
    expect(a.caveEnter).toMatchObject({ ok: false, reason: "far" });
    a.caveEnter = null;

    const c = await enter(a, "d3", gate.x, gate.z);
    expect(c.cave).toEqual({ type: "cave", cleared: false, opened: false, traps: [] });
    const me = c.see(c.id)!;
    expect(Math.hypot(me.x - d3.start.x, me.z - d3.start.z)).toBeLessThanOrEqual(d3.start.radius + 0.01);
    // マッシド・トレントと、最奥のマッシドキングが見える
    await c.teleport(-20, 50);
    await waitFor(() => c.enemies.some((e) => e.kind === "treant"));
    await beatBoss(c, 0, 132);
    expect(c.cave?.bosses).toEqual(["d3"]);
    // 宝箱を開けて、帰り道の光から出る
    await c.teleport(d3.chest.x, d3.chest.z - 1);
    await waitFor(() => c.cave?.opened === true);
    expect(c.count("king_spore")).toBeGreaterThan(0);
    await c.teleport(d3.bossExit.x, d3.bossExit.z);
    c.sendRaw({ type: "leaveCave" });
    await waitFor(() => c.caveLeave !== null && c.closed);
    expect(c.caveLeave).toEqual({ type: "caveLeave", ok: true });

    const back = await TestClient.connect(a.token);
    await waitFor(() => back.inventory !== null);
    expect(back.count("king_spore")).toBeGreaterThan(0);
    const p = back.see(back.id)!;
    expect(Math.hypot(p.x - gate.returnX, p.z - gate.returnZ)).toBeLessThan(0.01);

    // ゴブリンの洞窟でゴブリンロードを倒すと、マッシドキングの記録も残っている
    const c1 = await enter(back, "d1", CAVE_ENTRANCE_X, CAVE_ENTRANCE_Z - 2);
    await beatBoss(c1, 0, 128);
    expect(c1.cave?.bosses).toEqual(["d1", "d3"]);
    await c1.close();
  });
});
