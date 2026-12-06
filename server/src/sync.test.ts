import {
  ATTACK_COOLDOWN,
  MAX_MESSAGES_PER_SECOND,
  PLAYER_WALK_SPEED,
  SCARECROW_MAX_HP,
  SCARECROW_STATS,
  SCARECROW_X,
  SCARECROW_Z,
  SIM_DT,
  SPAWN_RADIUS,
  SPAWN_X,
  SPAWN_Z,
  SWORDSMAN_STATS,
  calcDamage,
} from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { TestClient, sleep, useLocalWorker, waitFor } from "../test/testClient.js";

// wrangler で Worker（Durable Object を含む）をローカルに起動し、
// 2人分の WebSocket 接続をまねて、位置が同期されることを確かめる

useLocalWorker();

describe("マルチプレイの同期（Cloudflare Durable Object）", () => {
  it("2人が入ると、お互いの位置が見え、動きが相手に届き、抜けると消える", async () => {
    const a = await TestClient.connect();
    const b = await TestClient.connect();

    // お互いが見える（同じ部屋に入っている）
    await waitFor(() => a.see(b.id) !== undefined && b.see(a.id) !== undefined);
    const startX = b.see(a.id)!.x;
    const startZ = b.see(a.id)!.z;
    // 出現位置は王都（Worker が地形を読み込めていれば、ここに現れる）
    expect(Math.hypot(startX - SPAWN_X, startZ - SPAWN_Z)).toBeLessThanOrEqual(SPAWN_RADIUS);

    // A が東へ1秒ぶん（30回）歩く
    a.sendInputs(1, 30, 1, 0);
    await waitFor(() => a.see(a.id)?.lastSeq === 30);
    await waitFor(() => b.see(a.id)!.x > startX + PLAYER_WALK_SPEED * 0.99);

    // B から見た A の位置が、server の計算どおり
    const seenByB = b.see(a.id)!;
    expect(seenByB.x).toBeCloseTo(startX + 30 * SIM_DT * PLAYER_WALK_SPEED, 3);
    expect(seenByB.z).toBeCloseTo(startZ, 3);
    expect(seenByB.facing).toBeCloseTo(Math.PI / 2, 3);

    // A が抜けると、B の画面から消える
    await a.close();
    await waitFor(() => b.see(a.id) === undefined);
    await b.close();
  });

  it("入力を一度に大量に送っても、速く動きすぎない", async () => {
    const a = await TestClient.connect();
    const startZ = a.see(a.id)!.z;

    // 100回ぶん（3秒強ぶん）を一度に送り、0.5秒だけ待つ
    a.sendInputs(1, 100, 0, 1);
    await sleep(500);

    // 0.5秒で進めるのは、およそ「0.5秒ぶん＋ゆれの吸収ぶん」まで
    const moved = a.see(a.id)!.z - startZ;
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(PLAYER_WALK_SPEED * 1.0);
    await a.close();
  });

  it("おかしな入力は無視する", async () => {
    const a = await TestClient.connect();
    const beforeX = a.see(a.id)!.x;

    a.sendRaw({ type: "input", inputs: [{ seq: 1, mx: "fast", mz: 0, dodge: false }] });
    a.sendRaw({ type: "input", inputs: [{ seq: 2, mx: Number.NaN, mz: 0, dodge: false }] });
    a.sendRaw({ type: "input", inputs: [{ seq: 3.5, mx: 1, mz: 0, dodge: false }] });
    a.sendRaw({ type: "input", inputs: "not array" });
    a.sendRaw({ type: "input", inputs: Array.from({ length: 50 }, (_, i) => ({ seq: 10 + i, mx: 1, mz: 0, dodge: false })) });
    a.sendRaw("壊れたメッセージ");
    await sleep(300);

    const after = a.see(a.id)!;
    expect(after.x).toBe(beforeX);
    expect(after.lastSeq).toBe(0);
    await a.close();
  });

  it("2人で同じかかしを叩くと、お互いの画面で同じ HP になる", async () => {
    const a = await TestClient.connect();
    const b = await TestClient.connect();
    await waitFor(() => a.see(b.id) !== undefined && b.see(a.id) !== undefined);
    expect(a.scarecrowHp).toBe(SCARECROW_MAX_HP);

    // 2人ともかかしのそばへ歩く（A は南、B は東）
    await Promise.all([a.walkTo(SCARECROW_X, SCARECROW_Z - 2), b.walkTo(SCARECROW_X + 2, SCARECROW_Z)]);

    // 2人とも、かかしのほうを向いて1回ずつ攻撃する
    a.attack(0, 0.01);
    b.attack(-0.01, 0);
    const hit = calcDamage(SWORDSMAN_STATS.attack, "none", SCARECROW_STATS);
    const expected = SCARECROW_MAX_HP - hit * 2;
    await waitFor(() => a.scarecrowHp === expected && b.scarecrowHp === expected);

    // 当たった知らせ（ダメージの数字）が、2人ともに届く
    for (const c of [a, b]) {
      expect(c.hits.map((h) => h.attackerId).sort()).toEqual([a.id, b.id].sort());
      expect(c.hits.every((h) => h.damage === hit && h.targetId === "scarecrow-1")).toBe(true);
    }
    // 相手が攻撃したことも見える（攻撃の動きを見せるため）
    expect(a.see(b.id)!.attackCount).toBe(1);
    expect(b.see(a.id)!.attackCount).toBe(1);

    // 待ち時間のあとに A がもう1回叩くと、B の画面でも同じだけ減る
    await a.idle(ATTACK_COOLDOWN * 1000 + 200);
    a.attack(0, 0.01);
    await waitFor(() => a.scarecrowHp === expected - hit && b.scarecrowHp === expected - hit);

    await a.close();
    await b.close();
  }, 60_000);

  it("2人で同じ敵を見ると、お互いの画面で同じ動きをする", async () => {
    const a = await TestClient.connect();
    const b = await TestClient.connect();
    // 入室すると、自分の持ち物（はじめは空）が届く
    await waitFor(() => a.inventory !== null && b.inventory !== null);
    expect(a.inventory).toEqual([]);

    // 敵が歩き出すまで見ている
    await sleep(6000);
    const common = [...a.enemyHistory.keys()].filter((t) => b.enemyHistory.has(t)).sort((x, y) => x - y);
    expect(common.length).toBeGreaterThan(50);
    // 同じ回の配信では、2人に同じ敵の位置・動き・HP が届く
    for (const t of common) expect(a.enemyHistory.get(t)).toEqual(b.enemyHistory.get(t));
    // 草原の敵がいて、そのうちどれかは動いている
    const first = a.enemyHistory.get(common[0]!)!;
    const last = a.enemyHistory.get(common[common.length - 1]!)!;
    expect(first.some((e) => e.kind === "slime") && first.some((e) => e.kind === "rabbit")).toBe(true);
    const moved = last.filter((e, i) => e.x !== first[i]!.x || e.z !== first[i]!.z);
    expect(moved.length).toBeGreaterThan(0);

    await a.close();
    await b.close();
  }, 30_000);

  it("メッセージを送りすぎると切断される", async () => {
    const a = await TestClient.connect();
    for (let i = 0; i < MAX_MESSAGES_PER_SECOND + 10; i++) a.sendRaw({ type: "input", inputs: [] });
    await waitFor(() => a.closed);
  });
});
