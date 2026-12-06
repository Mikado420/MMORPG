import type { AddressInfo } from "node:net";
import type { Server } from "@colyseus/core";
import type { WebSocketTransport } from "@colyseus/ws-transport";
import { Client, type Room } from "@colyseus/sdk";
import {
  MSG_INPUT,
  PLAYER_WALK_SPEED,
  SIM_DT,
  WORLD_ROOM_NAME,
  type PlayerInput,
  type WorldStateView,
} from "@mmorpg/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGameServer } from "./app.js";

// 2人分の接続をまねて、位置が同期されることを確かめる

let server: Server;
let endpoint: string;

beforeAll(async () => {
  server = createGameServer();
  await server.listen(0);
  const address = (server.transport as WebSocketTransport).server!.address() as AddressInfo;
  endpoint = `ws://localhost:${address.port}`;
});

afterAll(async () => {
  await server.gracefullyShutdown(false);
});

/** 条件を満たすまで待つ（満たさなければ失敗） */
async function waitFor(check: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error("時間内に条件を満たしませんでした");
    await new Promise((r) => setTimeout(r, 20));
  }
}

function playerOf(room: Room, sessionId: string) {
  // 入った直後は、まだ最初の状態が届いていないことがある
  return (room.state as WorldStateView | undefined)?.players?.get(sessionId);
}

function sendInputs(room: Room, from: number, count: number, mx: number, mz: number): void {
  for (let i = 0; i < count; i++) {
    const input: PlayerInput = { seq: from + i, mx, mz, dodge: false };
    room.send(MSG_INPUT, input);
  }
}

describe("マルチプレイの同期", () => {
  it("2人が入ると、お互いの位置が見え、動きが相手に届き、抜けると消える", async () => {
    const a = await new Client(endpoint).joinOrCreate(WORLD_ROOM_NAME);
    const b = await new Client(endpoint).joinOrCreate(WORLD_ROOM_NAME);
    expect(a.roomId).toBe(b.roomId);

    // お互いが見える
    await waitFor(() => playerOf(a, b.sessionId) !== undefined && playerOf(b, a.sessionId) !== undefined);
    const startX = playerOf(b, a.sessionId)!.x;
    const startZ = playerOf(b, a.sessionId)!.z;

    // A が東へ1秒ぶん（30回）歩く
    sendInputs(a, 1, 30, 1, 0);
    await waitFor(() => playerOf(a, a.sessionId)?.lastSeq === 30);
    await waitFor(() => playerOf(b, a.sessionId)!.x > startX + PLAYER_WALK_SPEED * 0.99);

    // B から見た A の位置が、server の計算どおり
    const seenByB = playerOf(b, a.sessionId)!;
    expect(seenByB.x).toBeCloseTo(startX + 30 * SIM_DT * PLAYER_WALK_SPEED, 3);
    expect(seenByB.z).toBeCloseTo(startZ, 3);
    expect(seenByB.facing).toBeCloseTo(Math.PI / 2, 3);

    // A が抜けると、B の画面から消える
    await a.leave();
    await waitFor(() => playerOf(b, a.sessionId) === undefined);
    await b.leave();
  });

  it("入力を一度に大量に送っても、速く動きすぎない", async () => {
    const a = await new Client(endpoint).joinOrCreate(WORLD_ROOM_NAME);
    await waitFor(() => playerOf(a, a.sessionId) !== undefined);
    const startZ = playerOf(a, a.sessionId)!.z;

    // 100回ぶん（3秒強ぶん）を一度に送り、0.5秒だけ待つ
    // （1秒に送れる数の上限より少なくする。超えると切断される）
    sendInputs(a, 1, 100, 0, 1);
    await new Promise((r) => setTimeout(r, 500));

    // 0.5秒で進めるのは、およそ「0.5秒ぶん＋ゆれの吸収ぶん」まで
    const moved = playerOf(a, a.sessionId)!.z - startZ;
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(PLAYER_WALK_SPEED * 1.0);
    await a.leave();
  });

  it("おかしな入力は無視する", async () => {
    const a = await new Client(endpoint).joinOrCreate(WORLD_ROOM_NAME);
    await waitFor(() => playerOf(a, a.sessionId) !== undefined);
    const beforeX = playerOf(a, a.sessionId)!.x;

    a.send(MSG_INPUT, { seq: 1, mx: "fast", mz: 0, dodge: false });
    a.send(MSG_INPUT, { seq: 2, mx: Number.NaN, mz: 0, dodge: false });
    a.send(MSG_INPUT, { seq: 3.5, mx: 1, mz: 0, dodge: false });
    await new Promise((r) => setTimeout(r, 300));

    const after = playerOf(a, a.sessionId)!;
    expect(after.x).toBe(beforeX);
    expect(after.lastSeq).toBe(0);
    await a.leave();
  });
});
