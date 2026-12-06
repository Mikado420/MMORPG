import {
  CLOSE_CODE_REPLACED,
  CONNECT_TIMEOUT_MS,
  INPUT_SEND_INTERVAL_MS,
  MAX_INPUTS_PER_MESSAGE,
  WS_PATH,
  type ClientMessage,
  type InventoryEntry,
  type PlayerInput,
  type PlayerStateView,
  type ServerMessage,
  type WorldStateView,
} from "@mmorpg/shared";
import { loadToken, storeToken } from "./savedToken";

/**
 * 接続の状態
 * - offline：接続先がない（1人で動かす）
 * - connecting：接続中
 * - online：接続できた
 * - failed：接続できなかった、または切れた
 * - replaced：同じキャラで別の画面から入ったため、切られた
 */
export type NetStatus = "offline" | "connecting" | "online" | "failed" | "replaced";

/** サーバーとのやりとりをまとめる（ブラウザ標準の WebSocket を使う） */
export class Network {
  status: NetStatus = "offline";
  /** 状態が変わったときに呼ばれる */
  onStatusChange: (status: NetStatus) => void = () => {};
  /** サーバーから全員の状態が届いたときに呼ばれる */
  onState: (state: WorldStateView, selfId: string) => void = () => {};
  /** 自分の持ち物の一覧が届いたときに呼ばれる */
  onInventory: (items: readonly InventoryEntry[]) => void = () => {};
  /** 部屋にいる人の名前の一覧が届いたときに呼ばれる */
  onNames: (names: ReadonlyMap<string, string>) => void = () => {};
  /** 部屋にいる人の名前（id → 名前） */
  names = new Map<string, string>();
  private ws: WebSocket | null = null;
  /** 自分の id（入室するまでは空） */
  selfId = "";
  /** まだ送っていない入力（まとめて送る） */
  private outbox: PlayerInput[] = [];
  private lastFlushAt = 0;

  get online(): boolean {
    return this.status === "online";
  }

  connect(url: string): void {
    this.setStatus("connecting");
    const ws = new WebSocket(`${url}${WS_PATH}`);
    this.ws = ws;
    const timer = setTimeout(() => {
      console.warn("[network] 接続が時間内に終わりませんでした");
      ws.close();
      this.fail();
    }, CONNECT_TIMEOUT_MS);

    // つながったら、端末に保存した合言葉を送って入室する（はじめてなら合言葉なし）
    ws.addEventListener("open", () => {
      const token = loadToken();
      this.send({ type: "hello", ...(token ? { token } : {}) });
    });
    ws.addEventListener("message", (e) => {
      if (typeof e.data !== "string") return;
      const msg = JSON.parse(e.data) as ServerMessage;
      if (msg.type === "welcome") {
        clearTimeout(timer);
        this.selfId = msg.id;
        storeToken(msg.token);
        this.names = new Map([[msg.id, msg.name]]);
        this.onNames(this.names);
        this.setStatus("online");
      } else if (msg.type === "state" && this.selfId) {
        const players = new Map<string, PlayerStateView>();
        for (const p of msg.players) players.set(p.id, p);
        this.onState(
          { players, enemies: msg.enemies ?? [], drops: msg.drops ?? [], hits: msg.hits ?? [], pickups: msg.pickups ?? [] },
          this.selfId,
        );
      } else if (msg.type === "inventory") {
        this.onInventory(msg.items);
      } else if (msg.type === "names") {
        this.names = new Map(msg.names.map((n) => [n.id, n.name]));
        this.onNames(this.names);
      }
    });
    ws.addEventListener("close", (e) => {
      clearTimeout(timer);
      if (this.ws !== ws) return;
      console.warn(`[network] 切断されました code=${e.code}`);
      this.fail(e.code === CLOSE_CODE_REPLACED ? "replaced" : "failed");
    });
  }

  /** 自分の名前 */
  get selfName(): string {
    return this.names.get(this.selfId) ?? "";
  }

  /** 名前を変えたいと server に伝える（確かめ済みの名前を渡す） */
  rename(name: string): void {
    if (this.online) this.send({ type: "rename", name });
  }

  /** 入力をためておき、一定間隔（INPUT_SEND_INTERVAL_MS）でまとめて送る */
  sendInput(input: PlayerInput): void {
    if (!this.online) return;
    this.outbox.push(input);
    const now = performance.now();
    const full = this.outbox.length >= MAX_INPUTS_PER_MESSAGE;
    if (!full && now - this.lastFlushAt < INPUT_SEND_INTERVAL_MS) return;
    this.lastFlushAt = now;
    this.send({ type: "input", inputs: this.outbox });
    this.outbox = [];
  }

  private send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private fail(status: "failed" | "replaced" = "failed"): void {
    this.ws = null;
    this.outbox = [];
    this.names = new Map();
    this.onNames(this.names);
    this.setStatus(status);
  }

  private setStatus(status: NetStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.onStatusChange(status);
  }
}
