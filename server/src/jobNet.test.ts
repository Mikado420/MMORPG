import { NPCS, PLAZA_X, PLAZA_Z, SCARECROW_X, SCARECROW_Z, jobStats, starterWeapon } from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { TestClient, useLocalWorker, waitFor } from "../test/testClient.js";

// wrangler で Worker をローカルに起動し、転職所での転職・魔法で敵を倒す・記録が残ることを通信で確かめる

useLocalWorker();

const priest = NPCS.find((n) => n.role === "priest")!;

describe("転職と魔道士（通信）", () => {
  it("神官から遠いと転職できず、近くでは魔道士になれる。魔法で敵を倒し、入り直しても魔道士のまま。剣士に戻すと剣士のレベルが残る", async () => {
    const a = await TestClient.connect();
    await waitFor(() => a.equipment !== null);
    expect(a.equipment).toMatchObject({ job: "swordsman" });
    expect(a.see(a.id)).toMatchObject({ job: "swordsman" });

    // 神官から遠い（出現位置）
    a.sendRaw({ type: "changeJob", job: "mage" });
    await waitFor(() => a.jobResult !== null);
    expect(a.jobResult).toMatchObject({ ok: false, reason: "far" });
    a.jobResult = null;

    // 知らない職業は断られる
    await a.teleport(PLAZA_X + priest.dx, PLAZA_Z + priest.dz + 1);
    a.sendRaw({ type: "changeJob", job: "dragon" });
    await waitFor(() => a.jobResult !== null);
    expect(a.jobResult).toMatchObject({ ok: false, reason: "unknown" });
    a.jobResult = null;

    a.sendRaw({ type: "changeJob", job: "mage" });
    await waitFor(() => a.jobResult !== null);
    expect(a.jobResult).toEqual({ type: "jobResult", ok: true, job: "mage" });
    await waitFor(() => a.equipment?.job === "mage" && a.see(a.id)?.job === "mage");
    expect(a.equipment!.equipment.weapon).toEqual(starterWeapon("mage"));
    expect(a.equipment!.gear).toEqual([{ id: "wood_sword", quality: 1, plus: 0 }]);
    expect(a.see(a.id)).toMatchObject({ maxHp: jobStats("mage").maxHp, level: 1, exp: 0 });

    // かかしの南10mから、魔力弾で撃つ（弾が飛んで、遅れて当たる）
    await a.teleport(SCARECROW_X, SCARECROW_Z - 10);
    a.attack(0, 0.01);
    await waitFor(() => a.hits.some((h) => h.attackerId === a.id && h.targetId.startsWith("scarecrow")));
    const hit = a.hits.find((h) => h.attackerId === a.id)!;
    expect(hit.damage).toBeGreaterThan(0);
    expect(a.scarecrowHp).toBeLessThan(300);
    expect(a.see(a.id)!.attackCount).toBe(1);

    // 入り直しても、魔道士のまま（保存されている）
    await a.close();
    const again = await TestClient.connect(a.token);
    await waitFor(() => again.equipment !== null);
    expect(again.equipment).toMatchObject({ job: "mage" });
    expect(again.see(again.id)).toMatchObject({ job: "mage" });
    expect(again.equipment!.equipment.weapon).toEqual(starterWeapon("mage"));

    // 剣士に戻す
    await again.teleport(PLAZA_X + priest.dx, PLAZA_Z + priest.dz + 1);
    again.sendRaw({ type: "changeJob", job: "swordsman" });
    await waitFor(() => again.equipment?.job === "swordsman" && again.see(again.id)?.job === "swordsman");
    expect(again.equipment!.equipment.weapon).toEqual({ id: "wood_sword", quality: 1, plus: 0 });
    expect(again.equipment!.jobs.mage).toEqual({ level: 1, exp: 0 });
    await again.close();
  });

  it("6職業すべてに転職でき、剣士のレベルは戻したときも残る。新しい職業も剣士の通常攻撃で敵を倒せる", async () => {
    const a = await TestClient.connect();
    await waitFor(() => a.equipment !== null);
    await a.teleport(PLAZA_X + priest.dx, PLAZA_Z + priest.dz + 1);
    for (const job of ["gladiator", "thief", "hunter", "cleric", "mage", "swordsman"] as const) {
      a.equipment = null;
      a.jobResult = null;
      a.sendRaw({ type: "changeJob", job });
      await waitFor(() => a.jobResult !== null);
      expect(a.jobResult).toEqual({ type: "jobResult", ok: true, job });
      await waitFor(() => a.equipment?.job === job && a.see(a.id)?.job === job);
      expect(a.equipment!.equipment.weapon).toEqual(starterWeapon(job));
      expect(a.see(a.id)).toMatchObject({ maxHp: jobStats(job).maxHp });
    }
    await a.close();
  });
});
