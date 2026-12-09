import { CLOSE_CODE_TO_CAVE, DUNGEON_ENTRANCES, DUNGEON_LAYOUTS, RUIN_SWITCHES, dungeonOfCaveId } from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { TestClient, caveUrl, useLocalWorker, waitFor } from "../test/testClient.js";

// wrangler で Worker を起動し、湖畔の村の船頭から D2 湖底の遺跡（洞窟と同じ仕組みの別の部屋）へ渡り、
// 仕掛け扉を開けて、舟で戻るまでを確かめる

useLocalWorker();

const gate = DUNGEON_ENTRANCES.d2;
const d2 = DUNGEON_LAYOUTS.d2;

describe("D2 湖底の遺跡（洞窟と同じ仕組みの別の部屋）", () => {
  it("船頭のそばで舟に乗ると遺跡に入り、スイッチで扉が開き、舟で戻ると桟橋のそばに立つ", async () => {
    const a = await TestClient.connect();
    a.give("frog_leg", 2);
    await waitFor(() => a.count("frog_leg") === 2);
    // 船頭から遠い所では乗れない
    a.sendRaw({ type: "enterCave", dungeon: "d2" });
    await waitFor(() => a.caveEnter !== null);
    expect(a.caveEnter).toMatchObject({ ok: false, reason: "far" });
    // 知らないダンジョンは受け付けない（何も返らない）
    a.caveEnter = null;
    await a.teleport(gate.x, gate.z - 1);
    a.sendRaw({ type: "enterCave", dungeon: "d9" });
    a.sendRaw({ type: "enterCave", dungeon: "d2" });
    await waitFor(() => a.caveEnter !== null && a.closed);
    expect(a.caveEnter).toMatchObject({ ok: true });
    expect(a.closeCode).toBe(CLOSE_CODE_TO_CAVE);
    const cave = (a.caveEnter as unknown as { cave: string }).cave;
    expect(dungeonOfCaveId(cave)).toBe("d2");

    const c = await TestClient.connect(a.token, caveUrl(cave));
    await waitFor(() => c.inventory !== null && c.cave !== null);
    expect(c.count("frog_leg")).toBe(2);
    expect(c.cave).toEqual({ type: "cave", cleared: false, opened: false, doors: [false, false], traps: [] });
    // 舟着き場に立ち、遺跡の敵（水の精霊）が見える
    const me = c.see(c.id)!;
    expect(Math.hypot(me.x - d2.start.x, me.z - d2.start.z)).toBeLessThanOrEqual(d2.start.radius + 0.01);
    await c.teleport(0, 24);
    await waitFor(() => c.enemies.some((e) => e.kind === "water_spirit"));
    // 床のスイッチを踏むと扉が開く
    await c.teleport(RUIN_SWITCHES[0]!.x, RUIN_SWITCHES[0]!.z);
    await waitFor(() => c.cave?.doors?.[0] === true);

    // 舟で戻る
    await c.teleport(d2.exit.x, d2.exit.z + 1);
    c.sendRaw({ type: "leaveCave" });
    await waitFor(() => c.caveLeave !== null && c.closed);
    expect(c.caveLeave).toEqual({ type: "caveLeave", ok: true });

    const back = await TestClient.connect(a.token);
    await waitFor(() => back.inventory !== null);
    expect(back.count("frog_leg")).toBe(2);
    const p = back.see(back.id)!;
    expect(Math.hypot(p.x - gate.returnX, p.z - gate.returnZ)).toBeLessThan(0.01);
    await back.close();
  });
});
