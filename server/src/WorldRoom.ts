import { DurableObject } from "cloudflare:workers";
import {
  CLOSE_CODE_REPLACED,
  MAX_MESSAGE_LENGTH,
  SAVE_INTERVAL_MS,
  SIM_TICK_RATE,
  STATE_PATCH_INTERVAL_MS,
  WORLD_ROOM_MAX_CLIENTS,
  isSaveToken,
  sanitizeName,
  type EquipSlot,
  type ServerMessage,
} from "@mmorpg/shared";
import { NetStats } from "./netStats";
import { PlayerProgress } from "./playerProgress";
import { PlayerStore } from "./playerStore";
import { RateLimiter } from "./rateLimiter";
import { loadHeights } from "./terrainData";
import { ClientView, makeFrame } from "./viewSync";
import { WorldSim } from "./worldSim";

/**
 * WebSocket ごとに覚えておく情報（Cloudflare が接続に結びつけて保存する）。
 * token は hello を受け取って入室したあとに付く
 */
interface Attachment {
  id: string;
  token?: string;
}

/** 送りすぎたときの切断の理由コード（WebSocket の決まりで「規則違反」） */
const CLOSE_POLICY_VIOLATION = 1008;

/**
 * 第1大陸の部屋（1つの部屋＝1つの Durable Object）。
 * 入力を受け取り、server で移動・攻撃・敵の動きを計算して、一定間隔で、1人ずつその人の近くの人・敵・落ちているアイテム・当たった攻撃の変わったところを配る。
 * プレイヤーの記録はこの部屋の保存領域（SQLite）に、合言葉ごとに保存する。
 * 誰もいなくなったらタイマーを止め、Cloudflare が部屋をメモリから外せるようにする。
 */
export class WorldRoom extends DurableObject {
  private sim!: WorldSim;
  private store: PlayerStore;
  /** 入室している人の id → 合言葉（保存に使う） */
  private tokens = new Map<string, string>();
  private lastSaveAt = 0;
  private rates = new RateLimiter();
  /** 送りすぎで切断した接続（閉じ終わるまでのメッセージを無視する） */
  private kicked = new Set<string>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private broadcastTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickAt = 0;
  /** 接続ごとの、送ったものの記録（近くのものの差分だけを送るため） */
  private views = new Map<string, ClientView>();
  /** 送った量の記録 */
  private netStats = new NetStats();

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    this.store = new PlayerStore(ctx.storage.sql);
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
    // 部屋に入れるのは、合言葉の入った hello が届いてから
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    const att = this.attachmentOf(ws);
    if (!att || this.kicked.has(att.id)) return;
    const { id, token } = att;
    if (!this.rates.allow(id)) {
      console.warn(`[WorldRoom] 送りすぎのため切断 id=${id}`);
      this.kicked.add(id);
      ws.close(CLOSE_POLICY_VIOLATION, "too many messages");
      this.leave(id);
      return;
    }

    if (typeof message !== "string" || message.length > MAX_MESSAGE_LENGTH) return;
    let data: unknown;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    const msg = data as { type?: unknown; inputs?: unknown; token?: unknown; name?: unknown } | null;
    if (!token) {
      // まだ入室していない接続は、hello だけを受け付ける
      if (msg?.type === "hello") this.hello(ws, id, msg.token);
      return;
    }
    // メモリから外れたあとに起こされたときは、保存した記録で入り直したことにする
    if (!this.sim.has(id)) this.join(ws, id, token, this.loadProgress(token) ?? new PlayerProgress());

    if (msg?.type === "input") this.sim.receiveInputs(id, msg.inputs);
    else if (msg?.type === "equip") this.sim.equip(id, (msg as { index?: unknown }).index);
    else if (msg?.type === "unequip") this.sim.unequip(id, (msg as { slot?: unknown }).slot);
    else if (msg?.type === "enhance") {
      const slot = (msg as { slot?: unknown }).slot;
      const out = this.sim.enhance(id, slot);
      if (out) this.send(ws, { type: "enhanceResult", slot: slot as EquipSlot, ...out });
    } else if (msg?.type === "craftStart") {
      const m = msg as { recipe?: unknown; count?: unknown };
      const out = this.sim.craftStart(id, m.recipe, m.count);
      if (out) this.send(ws, { type: "craftStarted", ...out });
    } else if (msg?.type === "craftFinish") {
      const out = this.sim.craftFinish(id, (msg as { scores?: unknown }).scores);
      if (out) this.send(ws, { type: "craftResult", ...out });
    } else if (msg?.type === "rename") {
      const name = sanitizeName(msg.name);
      if (name) this.sim.rename(id, name);
    }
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

  /**
   * 合言葉を受け取って入室させる。
   * - 知っている合言葉なら、その記録で入る（同じ合言葉で入っている古い接続は切り、記録を引き継ぐ）
   * - 合言葉がない・知らない合言葉なら、新しい合言葉とはじめての記録を作る
   */
  private hello(ws: WebSocket, id: string, rawToken: unknown): void {
    let token = isSaveToken(rawToken) ? rawToken : null;
    let progress: PlayerProgress | null = null;
    if (token) progress = this.takeOver(ws, token) ?? this.loadProgress(token);
    if (!token || !progress) {
      token = this.store.issueToken();
      progress = new PlayerProgress();
      this.store.save(token, progress.toSave());
      console.log(`[WorldRoom] 新しい合言葉を発行 id=${id}`);
    }
    ws.serializeAttachment({ id, token } satisfies Attachment);
    this.join(ws, id, token, progress);
  }

  /** 同じ合言葉で入っている古い接続があれば切り、その人の記録（最新）を返す */
  private takeOver(ws: WebSocket, token: string): PlayerProgress | null {
    for (const other of this.ctx.getWebSockets()) {
      const att = this.attachmentOf(other);
      if (other === ws || att?.token !== token) continue;
      const progress = this.sim.progressOf(att.id) ?? null;
      console.log(`[WorldRoom] 同じ合言葉で入り直したため、古い接続を切る id=${att.id}`);
      this.kicked.add(att.id);
      this.leave(att.id);
      try {
        other.close(CLOSE_CODE_REPLACED, "replaced");
      } catch {
        // すでに閉じている
      }
      if (progress) return progress;
    }
    return null;
  }

  private loadProgress(token: string): PlayerProgress | null {
    const save = this.store.load(token);
    return save ? new PlayerProgress(save) : null;
  }

  private join(ws: WebSocket, id: string, token: string, progress: PlayerProgress): void {
    this.sim.addPlayer(id, undefined, progress);
    this.tokens.set(id, token);
    // 入り直したときは、はじめから全部送り直す
    this.views.delete(id);
    this.send(ws, { type: "welcome", id, token, name: progress.name });
    console.log(`[WorldRoom] 入室 id=${id} 人数=${this.sim.size}`);
    this.startLoop();
  }

  /** 部屋から出す。記録はすぐ保存する */
  private leave(id: string): void {
    if (!this.sim.has(id)) return;
    this.saveOne(id);
    this.sim.removePlayer(id);
    this.tokens.delete(id);
    this.rates.forget(id);
    this.views.delete(id);
    console.log(`[WorldRoom] 退室 id=${id} 人数=${this.sim.size}`);
    if (this.sim.size === 0) this.stopLoop();
  }

  /** その人の記録を保存する（変化がなくても書く） */
  private saveOne(id: string): void {
    const token = this.tokens.get(id);
    const progress = this.sim.progressOf(id);
    if (!token || !progress) return;
    this.store.save(token, progress.toSave());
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
      if (now - this.lastSaveAt >= SAVE_INTERVAL_MS) {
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
    console.log("[WorldRoom] 誰もいないので止めます");
  }

  /**
   * 近くの人・敵・落ちているアイテムの、変わったところだけを、1人ずつ送る。
   * 名前の一覧は、変わったときに全員に送る
   */
  private broadcast(): void {
    const sim = this.sim;
    const frame = makeFrame(sim.tickCount, sim.snapshot(), sim.enemySnapshot(), sim.dropSnapshot(), sim.takeHits(), sim.takePickups());
    // 送るのは入室している接続だけ
    const sockets = this.ctx.getWebSockets().filter((ws) => this.attachmentOf(ws)?.token);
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
    const inventory = this.sim.takeInventoryUpdates();
    const equipment = this.sim.takeEquipmentUpdates();
    if (inventory.length === 0 && equipment.length === 0) return;
    const byId = new Map(sockets.map((ws) => [this.attachmentOf(ws)?.id, ws]));
    for (const [id, items] of inventory) {
      const ws = byId.get(id);
      if (ws) this.send(ws, { type: "inventory", items });
    }
    for (const [id, view] of equipment) {
      const ws = byId.get(id);
      if (ws) this.send(ws, { type: "equipment", ...view });
    }
  }

  private send(ws: WebSocket, msg: ServerMessage | string): void {
    const text = typeof msg === "string" ? msg : JSON.stringify(msg);
    this.netStats.count(text);
    try {
      ws.send(text);
    } catch {
      // 閉じかけの接続は webSocketClose で片付く
    }
  }

  private idOf(ws: WebSocket): string | null {
    return this.attachmentOf(ws)?.id ?? null;
  }

  private attachmentOf(ws: WebSocket): Attachment | null {
    return (ws.deserializeAttachment() as Attachment | null) ?? null;
  }
}
