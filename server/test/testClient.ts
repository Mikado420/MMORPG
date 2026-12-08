import { fileURLToPath } from "node:url";
import {
  CAVE_PATH,
  TEST_RESTART_PATH,
  PLAYER_WALK_SPEED,
  SIM_DT,
  WS_PATH,
  WorldStateCache,
  type EnemySnapshot,
  type CaveEnterMessage,
  type CaveLeaveMessage,
  type CaveStatusMessage,
  type ChestMessage,
  type CraftResultMessage,
  type CraftStartedMessage,
  type EnhanceResultMessage,
  type EquipmentView,
  type HitEvent,
  type InventoryEntry,
  type JobResultMessage,
  type PlayerInput,
  type PlayerSnapshot,
  type PoiResultMessage,
  type PoiStartedMessage,
  type PoiStateMessage,
  type ShopResultMessage,
  type ServerMessage,
  type StelesMessage,
  type TransferCodeMessage,
  type WarpResultMessage,
} from "@mmorpg/shared";
import { createTestHarness, type TestHarness } from "wrangler";
import { afterAll, beforeAll } from "vitest";

// テスト用：wrangler で Worker（Durable Object を含む）をローカルに起動し、WebSocket の接続をまねる

let harness: TestHarness;
let endpoint: string;
let origin: string;

/** このテストファイルの最初に Worker を起動し、最後に止める（describe の外で1回呼ぶ） */
export function useLocalWorker(): void {
  beforeAll(async () => {
    const configPath = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));
    // テスト用のメッセージ（場所を移す・アイテムを足す）を受け付けるようにする
    harness = createTestHarness({ workers: [{ configPath, vars: { TEST_HOOKS: "1" } }] });
    const { url } = await harness.listen();
    origin = url.origin.replace(/^http/, "ws");
    endpoint = `${origin}${WS_PATH}`;
  });

  afterAll(async () => {
    await harness?.close();
  });
}

/** テスト用の1人ぶんの接続 */
export class TestClient {
  id = "";
  players = new Map<string, PlayerSnapshot>();
  enemies: EnemySnapshot[] = [];
  /** 届いた「攻撃が当たった」知らせ（古い順） */
  hits: HitEvent[] = [];
  /** 届いた敵の状態（server の計算の回数ごと） */
  enemyHistory = new Map<number, EnemySnapshot[]>();
  /** 自分の持ち物（届くまでは null） */
  inventory: InventoryEntry[] | null = null;
  /** 自分の装備（届くまでは null）と、最後に届いた強化の結果 */
  equipment: EquipmentView | null = null;
  enhanceResult: EnhanceResultMessage | null = null;
  /** 最後に届いた、鍛冶を始められたかの知らせと、鍛冶の結果 */
  craftStarted: CraftStartedMessage | null = null;
  craftResult: CraftResultMessage | null = null;
  /** 最後に届いた、触れた石碑の一覧と、石碑での移動の結果 */
  steles: StelesMessage | null = null;
  warpResult: WarpResultMessage | null = null;
  /** 最後に届いた、転職の結果 */
  jobResult: JobResultMessage | null = null;
  /** 持っているゴールドと、最後に届いた場所の知らせ・店の結果 */
  gold = 0;
  poiStarted: PoiStartedMessage | null = null;
  poiResult: PoiResultMessage | null = null;
  poiState: PoiStateMessage | null = null;
  shopResult: ShopResultMessage | null = null;
  /** 最後に届いた、洞窟に入れたか・洞窟の様子・宝箱・洞窟から出られたかの知らせ */
  caveEnter: CaveEnterMessage | null = null;
  cave: CaveStatusMessage | null = null;
  chest: ChestMessage | null = null;
  caveLeave: CaveLeaveMessage | null = null;
  caveDenied = false;
  /** 最後に届いた、引き継ぎコードの発行の結果 */
  transferCode: TransferCodeMessage | null = null;
  /** server が発行した合言葉と、自分の名前 */
  token = "";
  name = "";
  /** 部屋にいる人の名前（id → 名前） */
  names = new Map<string, string>();
  /** 届いた差分を重ねて、近くの状態を組み立て直す */
  private cache = new WorldStateCache();
  /** 届いた状態のメッセージの数と、全部 */
  stateCount = 0;
  closed = false;
  /** 切られたときの理由コード */
  closeCode = 0;
  private constructor(private ws: WebSocket) {
    ws.addEventListener("message", (e) => {
      const msg = JSON.parse(String(e.data)) as ServerMessage;
      if (msg.type === "welcome") {
        this.id = msg.id;
        this.token = msg.token;
        this.name = msg.name;
      }
      if (msg.type === "names") this.names = new Map(msg.names.map((n) => [n.id, n.name]));
      if (msg.type === "state") {
        const view = this.cache.apply(msg);
        this.players = new Map(this.cache.players);
        this.enemies = [...view.enemies];
        this.hits.push(...view.hits);
        this.enemyHistory.set(msg.tick, this.enemies);
        this.stateCount++;
      }
      if (msg.type === "inventory") {
        this.inventory = msg.items;
        this.gold = msg.gold;
      }
      if (msg.type === "poiStarted") this.poiStarted = msg;
      if (msg.type === "poiResult") this.poiResult = msg;
      if (msg.type === "poi") this.poiState = msg;
      if (msg.type === "shopResult") this.shopResult = msg;
      if (msg.type === "equipment") this.equipment = msg;
      if (msg.type === "enhanceResult") this.enhanceResult = msg;
      if (msg.type === "craftStarted") this.craftStarted = msg;
      if (msg.type === "craftResult") this.craftResult = msg;
      if (msg.type === "steles") this.steles = msg;
      if (msg.type === "warpResult") this.warpResult = msg;
      if (msg.type === "jobResult") this.jobResult = msg;
      if (msg.type === "caveEnter") this.caveEnter = msg;
      if (msg.type === "cave") this.cave = msg;
      if (msg.type === "chest") this.chest = msg;
      if (msg.type === "caveLeave") this.caveLeave = msg;
      if (msg.type === "caveDenied") this.caveDenied = true;
      if (msg.type === "transferCode") this.transferCode = msg;
    });
    ws.addEventListener("close", (e) => {
      this.closed = true;
      this.closeCode = e.code;
    });
  }

  /**
   * 接続して hello を送り、入室するまで待つ。token を渡すと、その合言葉のキャラで入る。
   * url を渡すと、そこへつなぐ（洞窟の部屋など。caveUrl で作る）
   */
  static async connect(token?: string, url = endpoint): Promise<TestClient> {
    const client = await TestClient.open(url);
    client.sendRaw({ type: "hello", ...(token ? { token } : {}) });
    await waitFor(() => client.id !== "" && client.players.has(client.id));
    return client;
  }

  /** 接続だけして、hello はまだ送らない */
  static async open(url = endpoint): Promise<TestClient> {
    const ws = new WebSocket(url);
    const client = new TestClient(ws);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener("open", () => resolve(), { once: true });
      ws.addEventListener("error", () => reject(new Error("接続できませんでした")), { once: true });
    });
    return client;
  }

  /** テスト用：その場所へ移る（server がテストのときだけ受け付ける）。届くまで待つ */
  async teleport(x: number, z: number): Promise<void> {
    this.sendRaw({ type: "test", op: "teleport", x, z });
    await waitFor(() => {
      const me = this.see(this.id);
      return !!me && Math.hypot(me.x - x, me.z - z) < 0.01;
    });
  }

  /** テスト用：持ち物にアイテムを足す */
  give(item: string, count: number): void {
    this.sendRaw({ type: "test", op: "item", item, count });
  }

  /** 持っている数 */
  count(item: string): number {
    return this.inventory?.find((e) => e.item === item)?.count ?? 0;
  }

  /** 接続先（テストで直接 WebSocket をつなぐときに使う） */
  get endpointUrl(): string {
    return endpoint;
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

  /** かかしの HP（見えていなければ undefined） */
  get scarecrowHp(): number | undefined {
    return this.enemies.find((e) => e.kind === "scarecrow")?.hp;
  }

  /**
   * (tx, tz) まで歩く（遠いうちは回避も使って急ぐ）。
   * 本物の client と同じく、0.1秒ごとに3回ぶんの入力を送る
   */
  async walkTo(tx: number, tz: number): Promise<void> {
    let seq = this.see(this.id)!.lastSeq;
    const start = Date.now();
    for (;;) {
      const me = this.see(this.id)!;
      const dx = tx - me.x;
      const dz = tz - me.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.3) break;
      if (Date.now() - start > 40_000) throw new Error("目的地に着きませんでした");
      // 近づいたら、行き過ぎないようにゆっくり歩く
      const scale = Math.min(1, dist / (PLAYER_WALK_SPEED * SIM_DT * 6)) / dist;
      const dodge = dist > 15;
      const inputs: PlayerInput[] = [];
      for (let i = 0; i < 3; i++) inputs.push({ seq: ++seq, mx: dx * scale, mz: dz * scale, dodge });
      this.sendRaw({ type: "input", inputs });
      await sleep(100);
      // 送った入力が処理されるのを待ってから、次の向きを決める
      await waitFor(() => this.see(this.id)!.lastSeq === seq);
    }
  }

  /**
   * その場で ms ミリ秒だけ何もしない入力を送り続ける。
   * 待ち時間は入力の処理とともに減るため（本物の client も止まっている間は送り続ける）
   */
  async idle(ms: number): Promise<void> {
    let seq = this.see(this.id)!.lastSeq;
    for (let t = 0; t < ms; t += 100) {
      const inputs: PlayerInput[] = [];
      for (let i = 0; i < 3; i++) inputs.push({ seq: ++seq, mx: 0, mz: 0, dodge: false });
      this.sendRaw({ type: "input", inputs });
      await sleep(100);
    }
    await waitFor(() => this.see(this.id)!.lastSeq === seq);
  }

  /** 1回だけ (mx, mz) を向いて通常攻撃する */
  attack(mx: number, mz: number): void {
    const seq = this.see(this.id)!.lastSeq + 1;
    this.sendRaw({ type: "input", inputs: [{ seq, mx, mz, dodge: false, attack: true }] });
  }

  /** 1回だけスキルを使う（枠の番号 1〜4） */
  skill(skill: 1 | 2 | 3 | 4): void {
    const seq = this.see(this.id)!.lastSeq + 1;
    this.sendRaw({ type: "input", inputs: [{ seq, mx: 0, mz: 0, dodge: false, skill }] });
  }

  async close(): Promise<void> {
    this.ws.close();
    await waitFor(() => this.closed);
  }
}

/** その洞窟の部屋の接続先 */
export function caveUrl(cave: string): string {
  return `${origin}${CAVE_PATH}?id=${cave}`;
}

/** Worker の、WebSocket でない受付の URL（引き継ぎの受付など） */
export function httpUrl(path: string): string {
  return `${origin.replace(/^ws/, "http")}${path}`;
}

/** テスト用：部屋（Durable Object）を作り直させて、更新・再起動をまねる（洞窟なら番号を渡す。外の部屋は省く） */
export async function restartRoom(cave?: string): Promise<void> {
  const query = cave ? `room=cave&id=${cave}` : "room=world";
  const res = await fetch(httpUrl(`${TEST_RESTART_PATH}?${query}`));
  if (!res.ok) throw new Error("再起動をまねられませんでした");
}

/** 条件を満たすまで待つ（満たさなければ失敗） */
export async function waitFor(check: () => boolean, timeoutMs = 5000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error("時間内に条件を満たしませんでした");
    await new Promise((r) => setTimeout(r, 20));
  }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
