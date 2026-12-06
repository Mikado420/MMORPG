import { DurableObject } from "cloudflare:workers";
import {
  MAX_MESSAGE_LENGTH,
  MAX_MESSAGES_PER_SECOND,
  SIM_TICK_RATE,
  STATE_PATCH_INTERVAL_MS,
  WORLD_ROOM_MAX_CLIENTS,
  type ServerMessage,
} from "@mmorpg/shared";
import { loadHeights } from "./terrainData";
import { WorldSim } from "./worldSim";

/** WebSocket ごとに覚えておく情報（Cloudflare が接続に結びつけて保存する） */
interface Attachment {
  id: string;
}

/** 1つの接続の、メッセージの数を数える（送りすぎを防ぐ） */
interface RateCounter {
  windowStart: number;
  count: number;
}

/** 送りすぎたときの切断の理由コード（WebSocket の決まりで「規則違反」） */
const CLOSE_POLICY_VIOLATION = 1008;

/**
 * 第1大陸の部屋（1つの部屋＝1つの Durable Object）。
 * 入力を受け取り、server で移動・攻撃・敵の動きを計算して、一定間隔で全員の位置・敵・落ちているアイテム・当たった攻撃を配る。
 * 誰もいなくなったらタイマーを止め、Cloudflare が部屋をメモリから外せるようにする。
 */
export class WorldRoom extends DurableObject {
  private sim!: WorldSim;
  private rates = new Map<string, RateCounter>();
  /** 送りすぎで切断した接続（閉じ終わるまでのメッセージを無視する） */
  private kicked = new Set<string>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private broadcastTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickAt = 0;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    // 地形を読み込み終わるまで、入室やメッセージの処理を待たせる
    ctx.blockConcurrencyWhile(async () => {
      this.sim = new WorldSim(await loadHeights());
    });
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("WebSocket で接続してください", { status: 426 });
    }
    if (this.ctx.getWebSockets().length >= WORLD_ROOM_MAX_CLIENTS) {
      return new Response("部屋が満員です", { status: 503 });
    }

    const { 0: client, 1: server } = new WebSocketPair();
    const id = crypto.randomUUID();
    // 休止できる形（Hibernation API）で受け付ける。メッセージは webSocketMessage に届く
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id } satisfies Attachment);
    this.join(server, id);
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    const id = this.idOf(ws);
    if (!id || this.kicked.has(id)) return;
    if (!this.withinRate(id)) {
      console.warn(`[WorldRoom] 送りすぎのため切断 id=${id}`);
      this.kicked.add(id);
      ws.close(CLOSE_POLICY_VIOLATION, "too many messages");
      this.leave(id);
      return;
    }
    // メモリから外れたあとに起こされたときは、入り直したことにする
    if (!this.sim.has(id)) this.join(ws, id);

    if (typeof message !== "string" || message.length > MAX_MESSAGE_LENGTH) return;
    let data: unknown;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    const msg = data as { type?: unknown; inputs?: unknown } | null;
    if (msg?.type === "input") this.sim.receiveInputs(id, msg.inputs);
  }

  override webSocketClose(ws: WebSocket, code: number): void {
    const id = this.idOf(ws);
    try {
      ws.close(code === 1005 ? 1000 : code, "bye");
    } catch {
      // すでに閉じている
    }
    if (id) this.forget(id);
  }

  override webSocketError(ws: WebSocket): void {
    const id = this.idOf(ws);
    if (id) this.forget(id);
  }

  /** 接続が閉じ終わったら、その接続の記録をすべて消す */
  private forget(id: string): void {
    this.leave(id);
    this.kicked.delete(id);
  }

  private join(ws: WebSocket, id: string): void {
    this.sim.addPlayer(id);
    this.send(ws, { type: "welcome", id });
    console.log(`[WorldRoom] 入室 id=${id} 人数=${this.sim.size}`);
    this.startLoop();
  }

  private leave(id: string): void {
    if (!this.sim.has(id)) return;
    this.sim.removePlayer(id);
    this.rates.delete(id);
    console.log(`[WorldRoom] 退室 id=${id} 人数=${this.sim.size}`);
    if (this.sim.size === 0) this.stopLoop();
  }

  private startLoop(): void {
    if (this.tickTimer) return;
    this.lastTickAt = Date.now();
    this.tickTimer = setInterval(() => {
      const now = Date.now();
      this.sim.tick(now - this.lastTickAt);
      this.lastTickAt = now;
    }, 1000 / SIM_TICK_RATE);
    this.broadcastTimer = setInterval(() => this.broadcast(), STATE_PATCH_INTERVAL_MS);
  }

  /** 誰もいないときは計算も配信も止める（費用と負荷を抑える） */
  private stopLoop(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.broadcastTimer) clearInterval(this.broadcastTimer);
    this.tickTimer = null;
    this.broadcastTimer = null;
    console.log("[WorldRoom] 誰もいないので止めます");
  }

  private broadcast(): void {
    const text = JSON.stringify({
      type: "state",
      tick: this.sim.tickCount,
      players: this.sim.snapshot(),
      enemies: this.sim.enemySnapshot(),
      drops: this.sim.dropSnapshot(),
      hits: this.sim.takeHits(),
      pickups: this.sim.takePickups(),
    } satisfies ServerMessage);
    const sockets = this.ctx.getWebSockets();
    for (const ws of sockets) this.send(ws, text);
    // 持ち物が変わった人には、本人にだけ一覧を送る
    const updates = this.sim.takeInventoryUpdates();
    if (updates.length === 0) return;
    const byId = new Map(sockets.map((ws) => [this.idOf(ws), ws]));
    for (const [id, items] of updates) {
      const ws = byId.get(id);
      if (ws) this.send(ws, { type: "inventory", items });
    }
  }

  private send(ws: WebSocket, msg: ServerMessage | string): void {
    try {
      ws.send(typeof msg === "string" ? msg : JSON.stringify(msg));
    } catch {
      // 閉じかけの接続は webSocketClose で片付く
    }
  }

  private idOf(ws: WebSocket): string | null {
    const a = ws.deserializeAttachment() as Attachment | null;
    return a?.id ?? null;
  }

  /** 1秒ごとに数え直し、上限以内なら true */
  private withinRate(id: string): boolean {
    const now = Date.now();
    let r = this.rates.get(id);
    if (!r || now - r.windowStart >= 1000) {
      r = { windowStart: now, count: 0 };
      this.rates.set(id, r);
    }
    r.count++;
    return r.count <= MAX_MESSAGES_PER_SECOND;
  }
}
