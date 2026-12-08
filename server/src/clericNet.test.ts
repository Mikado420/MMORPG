import { CLERIC_SUPPORT_RANGE, MARCH_SEC, NPCS, PLAZA_X, PLAZA_Z } from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { TestClient, sleep, useLocalWorker, waitFor } from "../test/testClient.js";

// wrangler で Worker をローカルに起動し、聖職者の演奏が近くの人にだけ届くことを、複数の接続で確かめる

useLocalWorker();

const priest = NPCS.find((n) => n.role === "priest")!;
const PX = PLAZA_X + priest.dx;
const PZ = PLAZA_Z + priest.dz + 1;

describe("聖職者の演奏（通信）", () => {
  it("癒しの調べは10m以内の生きている人だけを回復し、行進曲の印はまわりの人にも見える", async () => {
    const a = await TestClient.connect();
    const near = await TestClient.connect();
    const far = await TestClient.connect();
    const dead = await TestClient.connect();
    await a.teleport(PX, PZ);
    a.sendRaw({ type: "test", op: "skills" });
    a.sendRaw({ type: "changeJob", job: "cleric" });
    await waitFor(() => a.see(a.id)?.job === "cleric");

    await near.teleport(PX + CLERIC_SUPPORT_RANGE - 2, PZ);
    await far.teleport(PX + CLERIC_SUPPORT_RANGE + 4, PZ);
    await dead.teleport(PX - 3, PZ);
    for (const c of [near, far]) c.sendRaw({ type: "test", op: "hp", hp: 5 });
    dead.sendRaw({ type: "test", op: "hp", hp: 0 });
    await waitFor(() => a.see(near.id)?.hp === 5 && a.see(far.id)?.hp === 5 && a.see(dead.id)?.hp === 0);

    // 癒しの調べ：近くの人だけに回復の知らせが届き、近くの人の画面でも回復が見える
    a.skill(1);
    await waitFor(() => near.hits.some((h) => h.heal && h.targetId === near.id && h.attackerId === a.id));
    await sleep(300);
    const healed = a.hits.filter((h) => h.heal && h.attackerId === a.id).map((h) => h.targetId);
    expect(healed).toContain(near.id);
    expect(healed).not.toContain(far.id);
    expect(healed).not.toContain(dead.id);
    expect(near.see(near.id)!.hp).toBeGreaterThan(5);
    expect(a.see(dead.id)!.hp).toBe(0);

    // 戦いの行進曲：近くの人に強化の印が付き、ほかの人の画面にも見える。遠くの人には付かない
    a.skill(2);
    await waitFor(() => (near.see(near.id)?.march ?? 0) > 0 && (near.see(a.id)?.march ?? 0) > 0);
    expect(near.see(near.id)!.march).toBeLessThanOrEqual(MARCH_SEC);
    expect(a.see(near.id)!.march).toBeGreaterThan(0);
    expect(far.see(far.id)!.march ?? 0).toBe(0);
    expect(a.see(far.id)!.march ?? 0).toBe(0);

    for (const c of [a, near, far, dead]) await c.close();
  });
});
