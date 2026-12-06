import {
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

/**
 * 接続の状態
 * - offline：接続先がない（1人で動かす）
 * - connecting：接続中
 * - online：接続できた
 * - failed：接続できなかった、または切れた
 */
export type NetStatus = "offline" | "connecting" | "online" | "failed";

/** サーバーとのやりとりをまとめる（ブラウザ標準の WebSocket を使う） */
export class Network {
  status: NetStatus = "offline";
  /** 状態が変わったときに呼ばれる */
  onStatusChange: (status: NetStatus) => void = () => {};
  /** サーバーから全員の状態が届いたときに呼ばれる */
  onState: (state: WorldStateView, selfId: string) => void = () => {};
  /** 自分の持ち物の一覧が届いたときに呼ばれる */
  onInventory: (items: readonly InventoryEntry[]) => void = () => {};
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

    ws.addEventListener("message", (e) => {
      if (typeof e.data !== "string") return;
      const msg = JSON.parse(e.data) as ServerMessage;
      if (msg.type === "welcome") {
        clearTimeout(timer);
        this.selfId = msg.id;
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
      }
    });
    ws.addEventListener("close", (e) => {
      clearTimeout(timer);
      if (this.ws !== ws) return;
      console.warn(`[network] 切断されました code=${e.code}`);
      this.fail();
    });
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

  private fail(): void {
    this.ws = null;
    this.outbox = [];
    this.setStatus("failed");
  }

  private setStatus(status: NetStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.onStatusChange(status);
  }
}
