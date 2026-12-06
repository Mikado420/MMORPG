import { fileURLToPath } from "node:url";
import {
  MAX_MESSAGES_PER_SECOND,
  PLAYER_WALK_SPEED,
  SIM_DT,
  SPAWN_RADIUS,
  SPAWN_X,
  SPAWN_Z,
  WS_PATH,
  type PlayerInput,
  type PlayerSnapshot,
  type ServerMessage,
} from "@mmorpg/shared";
import { createTestHarness, type TestHarness } from "wrangler";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// wrangler で Worker（Durable Object を含む）をローカルに起動し、
// 2人分の WebSocket 接続をまねて、位置が同期されることを確かめる

let harness: TestHarness;
let endpoint: string;

beforeAll(async () => {
  const configPath = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));
  harness = createTestHarness({ workers: [{ configPath }] });
  const { url } = await harness.listen();
  endpoint = `${url.origin.replace(/^http/, "ws")}${WS_PATH}`;
});

afterAll(async () => {
  await harness?.close();
});

/** テスト用の1人ぶんの接続 */
class TestClient {
  id = "";
  players = new Map<string, PlayerSnapshot>();
  closed = false;
  private constructor(private ws: WebSocket) {
    ws.addEventListener("message", (e) => {
      const msg = JSON.parse(String(e.data)) as ServerMessage;
      if (msg.type === "welcome") this.id = msg.id;
      if (msg.type === "state") this.players = new Map(msg.players.map((p) => [p.id, p]));
    });
    ws.addEventListener("close", () => {
      this.closed = true;
    });
  }

  static async connect(): Promise<TestClient> {
    const ws = new WebSocket(endpoint);
    const client = new TestClient(ws);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener("open", () => resolve(), { once: true });
      ws.addEventListener("error", () => reject(new Error("接続できませんでした")), { once: true });
    });
    await waitFor(() => client.id !== "" && client.players.has(client.id));
    return client;
  }

  /** 見えている id の人の状態 */
  see(id: string): PlayerSnapshot | undefined {
    return this.players.get(id);
  }

  sendRaw(data: unknown): void {
    this.ws.send(JSON.stringify(data));
  }

  /** seq が from から count 個の入力を、10個ずつまとめて送る */
  sendInputs(from: number, count: number, mx: number, mz: number): void {
    const inputs: PlayerInput[] = [];
    for (let i = 0; i < count; i++) inputs.push({ seq: from + i, mx, mz, dodge: false });
    for (let i = 0; i < inputs.length; i += 10) {
      this.sendRaw({ type: "input", inputs: inputs.slice(i, i + 10) });
    }
  }

  async close(): Promise<void> {
    this.ws.close();
    await waitFor(() => this.closed);
  }
}

/** 条件を満たすまで待つ（満たさなければ失敗） */
async function waitFor(check: () => boolean, timeoutMs = 5000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error("時間内に条件を満たしませんでした");
    await new Promise((r) => setTimeout(r, 20));
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

  it("メッセージを送りすぎると切断される", async () => {
    const a = await TestClient.connect();
    for (let i = 0; i < MAX_MESSAGES_PER_SECOND + 10; i++) a.sendRaw({ type: "input", inputs: [] });
    await waitFor(() => a.closed);
  });
});
