import {
  ATTACK_COOLDOWN,
  MAX_MESSAGES_PER_SECOND,
  PLAYER_WALK_SPEED,
  createMoveState,
  stepMovement,
  SCARECROW_MAX_HP,
  SCARECROW_STATS,
  SCARECROW_X,
  SCARECROW_Z,
  SIM_DT,
  SPAWN_RADIUS,
  SPAWN_X,
  SPAWN_Z,
  STARTER_STATS,
  NET_ROUND_DIGITS,
  VIEW_HYSTERESIS_M,
  VIEW_RADIUS_M,
  calcDamage,
  type EnemySnapshot,
} from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { TestClient, sleep, useLocalWorker, waitFor } from "../test/testClient.js";

// wrangler で Worker（Durable Object を含む）をローカルに起動し、
// 2人分の WebSocket 接続をまねて、位置が同期されることを確かめる

useLocalWorker();

/** 敵の動きを見比べる場所（かかしの先の草原。スライムの群れとアルミラが見える） */
const WATCH_X = 0;
const WATCH_Z = -600;

/** 王都の広場から、噴水の東・北の大通り・凱旋門の真ん中を通って北門の外へ出る（建物や門の柱には当たるため） */
async function leaveCapital(c: TestClient): Promise<void> {
  await c.walkTo(SPAWN_X + 9, SPAWN_Z + 6);
  await c.walkTo(SPAWN_X + 2, SPAWN_Z + 90);
  await c.walkTo(SPAWN_X, SPAWN_Z + 116);
}

describe("マルチプレイの同期（Cloudflare Durable Object）", () => {
  it("2人が入ると、お互いの位置が見え、動きが相手に届き、抜けると消える", async () => {
    const a = await TestClient.connect();
    const b = await TestClient.connect();

    // お互いが見える（同じ部屋に入っている）
    await waitFor(() => a.see(b.id) !== undefined && b.see(a.id) !== undefined);
    const startX = b.see(a.id)!.x;
    const startZ = b.see(a.id)!.z;
    const selfStartX = a.see(a.id)!.x;
    // 出現位置は王都（Worker が地形を読み込めていれば、ここに現れる）
    expect(Math.hypot(startX - SPAWN_X, startZ - SPAWN_Z)).toBeLessThanOrEqual(SPAWN_RADIUS);

    // A が東へ1秒ぶん（30回）歩く。進む距離は shared の同じ計算（動き出しの加速つき）で求める
    const sample = createMoveState();
    for (let i = 0; i < 30; i++) stepMovement(sample, { mx: 1, mz: 0, dodge: false }, SIM_DT);
    const walked = sample.x;
    a.sendInputs(1, 30, 1, 0);
    await waitFor(() => a.see(a.id)?.lastSeq === 30);
    await waitFor(() => b.see(a.id)!.x > startX + walked * 0.99);

    // B から見た A の位置が、server の計算どおり（ほかの人の位置と向きは小数第2位までに丸めて届く）
    const seenByB = b.see(a.id)!;
    const step = 10 ** -NET_ROUND_DIGITS;
    expect(Math.abs(seenByB.x - (startX + walked))).toBeLessThanOrEqual(step);
    expect(Math.abs(seenByB.z - startZ)).toBeLessThanOrEqual(step);
    expect(Math.abs(seenByB.facing - Math.PI / 2)).toBeLessThanOrEqual(step);
    // 自分の状態は丸めずに届く（予測のやり直しに使うため）
    expect(a.see(a.id)!.x).toBeCloseTo(selfStartX + walked, 6);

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

  it("遠くの敵や人は送られず、近づくと送られる。2人で同じかかしを叩くと、お互いの画面で同じ HP になる", async () => {
    const a = await TestClient.connect();
    const b = await TestClient.connect();
    await waitFor(() => a.see(b.id) !== undefined && b.see(a.id) !== undefined);
    // 王都からかかしまでは VIEW_RADIUS_M より遠いので、かかしは送られてこない
    expect(Math.hypot(SCARECROW_X - SPAWN_X, SCARECROW_Z - SPAWN_Z)).toBeGreaterThan(VIEW_RADIUS_M + SPAWN_RADIUS);
    expect(a.scarecrowHp).toBeUndefined();
    expect(b.scarecrowHp).toBeUndefined();

    // B だけがかかしの北へ歩くと、B にはかかしが見え、王都に残った A からは B が見えなくなる
    // （出現位置のゆらぎがあっても、送り続ける距離 VIEW_RADIUS_M + VIEW_HYSTERESIS_M より確実に遠くなる所まで行く）
    const farZ = SCARECROW_Z + 10;
    expect(Math.hypot(SCARECROW_X + 2 - SPAWN_X, farZ - SPAWN_Z)).toBeGreaterThan(VIEW_RADIUS_M + VIEW_HYSTERESIS_M + SPAWN_RADIUS);
    await leaveCapital(b);
    await b.walkTo(SCARECROW_X + 2, farZ);
    await waitFor(() => b.scarecrowHp === SCARECROW_MAX_HP && b.see(a.id) === undefined);
    await waitFor(() => a.see(b.id) === undefined);
    expect(a.scarecrowHp).toBeUndefined();

    // A も近づく（南）と、A にもかかしと B が見えるようになる。B はかかしのすぐ東へ戻る
    await leaveCapital(a);
    await a.walkTo(SCARECROW_X, SCARECROW_Z - 2);
    await b.walkTo(SCARECROW_X + 2, SCARECROW_Z);
    await waitFor(() => a.scarecrowHp === SCARECROW_MAX_HP && a.see(b.id) !== undefined && b.see(a.id) !== undefined);

    // 2人とも、かかしのほうを向いて1回ずつ攻撃する
    a.attack(0, 0.01);
    b.attack(-0.01, 0);
    const hit = calcDamage(STARTER_STATS.attack, "none", SCARECROW_STATS);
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
  }, 90_000);

  it("2人で同じ敵を見ると、お互いの画面で同じ動きをする", async () => {
    const a = await TestClient.connect();
    const b = await TestClient.connect();
    // 入室すると、自分の持ち物（はじめは空）が届く
    await waitFor(() => a.inventory !== null && b.inventory !== null);
    expect(a.inventory).toEqual([]);

    // 2人とも、かかしの先の草原（スライムとアルミラが見える所）へ歩く
    await Promise.all([leaveCapital(a), leaveCapital(b)]);
    await Promise.all([a.walkTo(SCARECROW_X, SCARECROW_Z - 2), b.walkTo(SCARECROW_X + 2, SCARECROW_Z)]);
    await Promise.all([a.walkTo(WATCH_X, WATCH_Z), b.walkTo(WATCH_X + 2, WATCH_Z)]);

    // 敵が歩き出すまで見ている（その場で入力は送り続ける）
    a.enemyHistory.clear();
    b.enemyHistory.clear();
    await Promise.all([a.idle(6000), b.idle(6000)]);
    const common = [...a.enemyHistory.keys()].filter((t) => b.enemyHistory.has(t)).sort((x, y) => x - y);
    expect(common.length).toBeGreaterThan(50);
    // 同じ回の配信では、2人に同じ敵の位置・動き・HP が届く（見える範囲の境目にいる敵は、2人で違うことがあるので除く）
    const inner = (list: readonly EnemySnapshot[]) =>
      list.filter((e) => Math.hypot(e.x - WATCH_X, e.z - WATCH_Z) < VIEW_RADIUS_M - 20).sort((x, y) => x.id.localeCompare(y.id));
    for (const t of common) expect(inner(a.enemyHistory.get(t)!)).toEqual(inner(b.enemyHistory.get(t)!));
    // 草原の敵がいて、そのうちどれかは動いている
    const first = inner(a.enemyHistory.get(common[0]!)!);
    const last = inner(a.enemyHistory.get(common[common.length - 1]!)!);
    expect(first.some((e) => e.kind === "slime") && first.some((e) => e.kind === "rabbit")).toBe(true);
    const moved = last.filter((e) => {
      const before = first.find((f) => f.id === e.id);
      return before && (e.x !== before.x || e.z !== before.z);
    });
    expect(moved.length).toBeGreaterThan(0);
    // 遠くの敵（見える範囲の外）は届いていない
    for (const e of a.enemies) expect(Math.hypot(e.x - a.see(a.id)!.x, e.z - a.see(a.id)!.z)).toBeLessThan(VIEW_RADIUS_M + VIEW_HYSTERESIS_M + 1);

    await a.close();
    await b.close();
  }, 90_000);

  it("メッセージを送りすぎると切断される", async () => {
    const a = await TestClient.connect();
    for (let i = 0; i < MAX_MESSAGES_PER_SECOND + 10; i++) a.sendRaw({ type: "input", inputs: [] });
    await waitFor(() => a.closed);
  });
});
