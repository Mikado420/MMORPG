import { NPCS, PLAZA_X, PLAZA_Z, SPIRIT_BIT_FIRE } from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { TestClient, useLocalWorker, waitFor } from "../test/testClient.js";

// wrangler で Worker をローカルに起動し、魔道士が呼んだ精霊が、2つの接続の両方の画面に見えることを確かめる

useLocalWorker();

const priest = NPCS.find((n) => n.role === "priest")!;
const PX = PLAZA_X + priest.dx;
const PZ = PLAZA_Z + priest.dz + 1;

describe("魔道士の精霊（通信）", () => {
  it("火の小精霊を呼ぶと、本人にも、近くの人にも精霊がいることが届く", async () => {
    const a = await TestClient.connect();
    const other = await TestClient.connect();
    await a.teleport(PX, PZ);
    await other.teleport(PX + 3, PZ);
    a.sendRaw({ type: "test", op: "skills" });
    a.sendRaw({ type: "changeJob", job: "mage" });
    await waitFor(() => a.see(a.id)?.job === "mage");
    expect(a.see(a.id)!.spirit ?? 0).toBe(0);

    // 枠は 火球・瞬間移動・水槍・火の小精霊 の順。4番目が火の小精霊
    a.skill(4);
    await waitFor(() => (a.see(a.id)?.spirit ?? 0) === SPIRIT_BIT_FIRE && (other.see(a.id)?.spirit ?? 0) === SPIRIT_BIT_FIRE);
    expect(other.see(other.id)!.spirit ?? 0).toBe(0);

    for (const c of [a, other]) await c.close();
  });
});
