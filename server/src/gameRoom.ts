import { DurableObject } from "cloudflare:workers";
import {
  MAX_MESSAGE_LENGTH,
  SAVE_INTERVAL_MS,
  SIM_TICK_RATE,
  STATE_PATCH_INTERVAL_MS,
  type ServerMessage,
} from "@mmorpg/shared";
import type { RoomEnv } from "./env";
import { NetStats } from "./netStats";
import type { PlayerProgress } from "./playerProgress";
import { RateLimiter } from "./rateLimiter";
import type { RoomSim } from "./roomSim";
import { testHook } from "./testHooks";
import { ClientView, makeFrame } from "./viewSync";

/**
 * WebSocket ごとに覚えておく情報（Cloudflare が接続に結びつけて保存する）。
 * token は hello を受け取って入室したあとに付く
 */
export interface Attachment {
  id: string;
  token?: string;
}

/** 届いたメッセージ（形は確かめていない） */
export type RawMessage = { type?: unknown; [key: string]: unknown } | null;

/** 送りすぎたときの切断の理由コード（WebSocket の決まりで「規則違反」） */
const CLOSE_POLICY_VIOLATION = 1008;

/**
 * 遊びの部屋（1つの部屋＝1つの Durable Object）の、外の大陸と洞窟で同じところ。
 * 接続を受け付け、合言葉の入った hello が届いたら入室させ、入力などを部屋の計算（RoomSim）に渡す。
 * 一定間隔で計算を進め、1人ずつその人の近くのものの変わったところだけを配る。
 * 誰もいなくなったらタイマーを止め、Cloudflare が部屋をメモリから外せるようにする。
 * 記録をどこに保存するか（外の大陸は自分の保存領域、洞窟は外の部屋へ返す）は、受け継いだ部屋で決める
 */
export abstract class GameRoom<S extends RoomSim> extends DurableObject<RoomEnv> {
  protected sim!: S;
  /** 入室している人の id → 合言葉（保存に使う） */
  protected tokens = new Map<string, string>();
  /** 送りすぎ・入れ替わりで切断した接続（閉じ終わるまでのメッセージを無視する） */
  protected kicked = new Set<string>();
  /** hello を受け取って、入室の手続きの途中にある接続（そのあいだに届いた hello は無視する） */
  private helloPending = new Set<string>();
  private lastSaveAt = 0;
  private rates = new RateLimiter();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private broadcastTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickAt = 0;
  /** 接続ごとの、送ったものの記録（近くのものの差分だけを送るため） */
  private views = new Map<string, ClientView>();
  /** 送った量の記録 */
  private netStats = new NetStats();

  /** ログに出す部屋の名前 */
  protected abstract readonly roomName: string;
  /** 同時に入れる接続の数 */
  protected abstract readonly maxClients: number;
  /** 変わった記録をまとめて保存する間隔 */
  protected readonly saveIntervalMs: number = SAVE_INTERVAL_MS;

  /** 合言葉を受け取って入室させる（洞窟では外の部屋に記録を確かめるので、非同期でもよい） */
  protected abstract hello(ws: WebSocket, id: string, rawToken: unknown): void | Promise<void>;
  /** 入室しているはずの接続が、部屋の計算にいない（メモリから外れたあとに起こされたなど） */
  protected abstract lostPlayer(ws: WebSocket, id: string, token: string): void;
  /** 入室している人から届いた、遊びのメッセージ */
  protected abstract route(ws: WebSocket, id: string, msg: RawMessage): void;
  /** その人の記録を保存する（leaving なら退室するところ） */
  protected abstract saveProgress(id: string, token: string, progress: PlayerProgress, leaving: boolean): void;
  /** 本人にだけ送るもののうち、部屋ごとのもの（石碑の記録・洞窟の様子など）を送る */
  protected sendPrivateUpdates(_byId: ReadonlyMap<string, WebSocket>): void {}
  /** 誰もいなくなったとき */
  protected onEmpty(): void {}
  /** 接続を受け付ける前に、要求を確かめる（断るときは返事を返す） */
  protected checkRequest(_request: Request): Response | null {
    return null;
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("WebSocket で接続してください", { status: 426 });
    }
    const denied = this.checkRequest(request);
    if (denied) return denied;
    if (this.ctx.getWebSockets().length >= this.maxClients) {
      return new Response("部屋が満員です", { status: 503 });
    }

    const { 0: client, 1: server } = new WebSocketPair();
    const id = crypto.randomUUID();
    // 休止できる形（Hibernation API）で受け付ける。メッセージは webSocketMessage に届く
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id } satisfies Attachment);
    // 部屋に入れるのは、合言葉の入った hello が届いてから
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    const att = this.attachmentOf(ws);
    if (!att || this.kicked.has(att.id)) return;
    const { id, token } = att;
    if (!this.rates.allow(id)) {
      console.warn(`[${this.roomName}] 送りすぎのため切断 id=${id}`);
      this.kick(ws, id, CLOSE_POLICY_VIOLATION, "too many messages");
      return;
    }

    if (typeof message !== "string" || message.length > MAX_MESSAGE_LENGTH) return;
    let data: unknown;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    const msg = data as RawMessage;
    if (!token) {
      // まだ入室していない接続は、hello だけを受け付ける
      if (msg?.type !== "hello" || this.helloPending.has(id)) return;
      this.helloPending.add(id);
      Promise.resolve(this.hello(ws, id, msg.token))
        .catch((e: unknown) => console.error(`[${this.roomName}] 入室できませんでした`, e))
        .finally(() => this.helloPending.delete(id));
      return;
    }
    if (!this.sim.has(id)) {
      this.lostPlayer(ws, id, token);
      if (!this.sim.has(id)) return;
    }
    if (msg?.type === "test") {
      if (this.env.TEST_HOOKS === "1") testHook(this.sim, id, msg);
      return;
    }
    this.route(ws, id, msg);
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

  /** 部屋から出して、接続を切る（このあと届くメッセージは無視する） */
  protected kick(ws: WebSocket, id: string, code: number, reason: string): void {
    this.kicked.add(id);
    this.leave(id);
    try {
      ws.close(code, reason);
    } catch {
      // すでに閉じている
    }
  }

  /** 入室させる。at を渡すとその場所に立つ（なければ出現位置） */
  protected join(ws: WebSocket, id: string, token: string, progress: PlayerProgress, at?: { x: number; z: number }): void {
    ws.serializeAttachment({ id, token } satisfies Attachment);
    this.sim.addPlayer(id, at, progress);
    this.tokens.set(id, token);
    // 入り直したときは、はじめから全部送り直す
    this.views.delete(id);
    this.send(ws, { type: "welcome", id, token, name: progress.name, serverTime: Date.now() });
    console.log(`[${this.roomName}] 入室 id=${id} 人数=${this.sim.size}`);
    this.startLoop();
  }

  /**
   * 部屋から出す。記録はすぐ保存する。
   * replacing は、同じ人がすぐ入り直すとき（誰もいなくなっても片付けない）
   */
  protected leave(id: string, replacing = false): void {
    if (!this.sim.has(id)) return;
    this.saveOne(id, true);
    this.sim.removePlayer(id);
    this.tokens.delete(id);
    this.rates.forget(id);
    this.views.delete(id);
    console.log(`[${this.roomName}] 退室 id=${id} 人数=${this.sim.size}`);
    if (this.sim.size === 0) {
      this.stopLoop();
      if (!replacing) this.onEmpty();
    }
  }

  /** その人の記録を保存する（変化がなくても書く） */
  protected saveOne(id: string, leaving = false): void {
    const token = this.tokens.get(id);
    const progress = this.sim.progressOf(id);
    if (!token || !progress) return;
    this.saveProgress(id, token, progress, leaving);
    progress.dirty = false;
  }

  /** 変化のあった人の記録だけを、まとめて保存する */
  private saveDirty(): void {
    for (const id of this.tokens.keys()) {
      if (this.sim.progressOf(id)?.dirty) this.saveOne(id);
    }
  }

  private startLoop(): void {
    if (this.tickTimer) return;
    this.lastTickAt = Date.now();
    this.lastSaveAt = this.lastTickAt;
    this.tickTimer = setInterval(() => {
      const now = Date.now();
      this.sim.tick(now - this.lastTickAt);
      this.lastTickAt = now;
      if (now - this.lastSaveAt >= this.saveIntervalMs) {
        this.lastSaveAt = now;
        this.saveDirty();
      }
    }, 1000 / SIM_TICK_RATE);
    this.broadcastTimer = setInterval(() => this.broadcast(), STATE_PATCH_INTERVAL_MS);
  }

  /** 誰もいないときは計算も配信も止める（費用と負荷を抑える） */
  private stopLoop(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.broadcastTimer) clearInterval(this.broadcastTimer);
    this.tickTimer = null;
    this.broadcastTimer = null;
    this.netStats.reset();
    console.log(`[${this.roomName}] 誰もいないので止めます`);
  }

  /**
   * 近くの人・敵・落ちているアイテムの、変わったところだけを、1人ずつ送る。
   * 名前の一覧は、変わったときに全員に送る
   */
  private broadcast(): void {
    const sim = this.sim;
    const frame = makeFrame(sim.tickCount, sim.snapshot(), sim.enemySnapshot(), sim.dropSnapshot(), sim.takeHits(), sim.takePickups());
    // 送るのは入室している接続だけ
    const sockets = this.ctx.getWebSockets().filter((ws) => {
      const att = this.attachmentOf(ws);
      return att?.token && !this.kicked.has(att.id);
    });
    const names = this.sim.takeNamesUpdate();
    const namesText = names ? JSON.stringify({ type: "names", names } satisfies ServerMessage) : null;
    for (const ws of sockets) {
      if (namesText) this.send(ws, namesText);
      const id = this.idOf(ws)!;
      let view = this.views.get(id);
      if (!view) {
        view = new ClientView();
        this.views.set(id, view);
      }
      const msg = view.build(id, frame);
      if (msg) this.send(ws, msg);
    }
    this.netStats.tick(Date.now(), sockets.length);
    // 持ち物・装備が変わった人には、本人にだけ送る
    const byId = new Map(sockets.map((ws) => [this.idOf(ws)!, ws]));
    for (const [id, items] of this.sim.takeInventoryUpdates()) {
      const ws = byId.get(id);
      if (ws) this.send(ws, { type: "inventory", items, gold: this.sim.progressOf(id)?.gold ?? 0 });
    }
    for (const [id, view] of this.sim.takeEquipmentUpdates()) {
      const ws = byId.get(id);
      if (ws) this.send(ws, { type: "equipment", ...view });
    }
    this.sendPrivateUpdates(byId);
  }

  protected send(ws: WebSocket, msg: ServerMessage | string): void {
    const text = typeof msg === "string" ? msg : JSON.stringify(msg);
    this.netStats.count(text);
    try {
      ws.send(text);
    } catch {
      // 閉じかけの接続は webSocketClose で片付く
    }
  }

  protected idOf(ws: WebSocket): string | null {
    return this.attachmentOf(ws)?.id ?? null;
  }

  protected attachmentOf(ws: WebSocket): Attachment | null {
    return (ws.deserializeAttachment() as Attachment | null) ?? null;
  }
}
