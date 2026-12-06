import {
  CLOSE_CODE_REPLACED,
  CONNECT_TIMEOUT_MS,
  INPUT_SEND_INTERVAL_MS,
  MAX_INPUTS_PER_MESSAGE,
  WS_PATH,
  WorldStateCache,
  type ClientMessage,
  type CraftResultMessage,
  type CraftStartedMessage,
  type EnhanceResultMessage,
  type RecipeId,
  type EquipmentView,
  type EquipSlot,
  type InventoryEntry,
  type PlayerInput,
  type ServerMessage,
  type SteleId,
  type StelesMessage,
  type WarpResultMessage,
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
  /** 自分の装備が届いたときに呼ばれる */
  onEquipment: (view: EquipmentView) => void = () => {};
  /** 強化の結果が届いたときに呼ばれる */
  onEnhanceResult: (result: EnhanceResultMessage) => void = () => {};
  onCraftStarted: (result: CraftStartedMessage) => void = () => {};
  onCraftResult: (result: CraftResultMessage) => void = () => {};
  /** 触れた石碑の一覧と、石碑での移動の結果が届いたときに呼ばれる */
  onSteles: (msg: StelesMessage) => void = () => {};
  onWarpResult: (result: WarpResultMessage) => void = () => {};
  /** 部屋にいる人の名前の一覧が届いたときに呼ばれる */
  onNames: (names: ReadonlyMap<string, string>) => void = () => {};
  /** 部屋にいる人の名前（id → 名前） */
  names = new Map<string, string>();
  private ws: WebSocket | null = null;
  /** 届いた差分を重ねて、近くの人・敵・アイテムの状態を組み立て直す */
  private cache = new WorldStateCache();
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
        this.cache.clear();
        storeToken(msg.token);
        this.names = new Map([[msg.id, msg.name]]);
        this.onNames(this.names);
        this.setStatus("online");
      } else if (msg.type === "state" && this.selfId) {
        this.onState(this.cache.apply(msg), this.selfId);
      } else if (msg.type === "inventory") {
        this.onInventory(msg.items);
      } else if (msg.type === "equipment") {
        this.onEquipment(msg);
      } else if (msg.type === "enhanceResult") {
        this.onEnhanceResult(msg);
      } else if (msg.type === "craftStarted") {
        this.onCraftStarted(msg);
      } else if (msg.type === "craftResult") {
        this.onCraftResult(msg);
      } else if (msg.type === "steles") {
        this.onSteles(msg);
      } else if (msg.type === "warpResult") {
        this.onWarpResult(msg);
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

  /** 装備を着ける（袋の index 番目）・外す・強化する。やってよいか・結果は server が決める */
  equip(index: number): void {
    if (this.online) this.send({ type: "equip", index });
  }

  unequip(slot: EquipSlot): void {
    if (this.online) this.send({ type: "unequip", slot });
  }

  enhance(slot: EquipSlot): void {
    if (this.online) this.send({ type: "enhance", slot });
  }

  /** 鍛冶を始める・ミニゲームの成績を送る。品質を決めるのは server */
  craftStart(recipe: RecipeId, count: number): void {
    if (this.online) this.send({ type: "craftStart", recipe, count });
  }

  craftFinish(scores: number[]): void {
    if (this.online) this.send({ type: "craftFinish", scores });
  }

  /** 転移の石碑で、別の石碑へ移動したいと伝える。移動してよいかは server が決める */
  warp(to: SteleId): void {
    if (this.online) this.send({ type: "warp", to });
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
    this.cache.clear();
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
