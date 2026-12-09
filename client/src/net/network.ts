import { syncServerTime } from "../daynight/clock";
import {
  CLOSE_CODE_CAVE_DENIED,
  CLOSE_CODE_REPLACED,
  CLOSE_CODE_TO_CAVE,
  CONNECT_TIMEOUT_MS,
  INPUT_SEND_INTERVAL_MS,
  MAX_INPUTS_PER_MESSAGE,
  WS_PATH,
  WorldStateCache,
  type DungeonId,
  type CaveEnterMessage,
  type CaveLeaveMessage,
  type CaveStatusMessage,
  type ChestMessage,
  type ClientMessage,
  type BrewResultMessage,
  type BrewStartedMessage,
  type CookResultMessage,
  type CookStartedMessage,
  type CraftResultMessage,
  type CraftStartedMessage,
  type EnhanceResultMessage,
  type DishId,
  type PotionId,
  type RecipeId,
  type EquipmentView,
  type EquipSlot,
  type ItemId,
  type InventoryEntry,
  type JobId,
  type JobResultMessage,
  type SkillResultMessage,
  type StatResultMessage,
  type StatSave,
  type PlayerInput,
  type PoiResultMessage,
  type PoiStartedMessage,
  type PoiStateMessage,
  type ShardClaimResultMessage,
  type ShardResultMessage,
  type ShopResultMessage,
  type ServerMessage,
  type SteleId,
  type StelesMessage,
  type TransferCodeMessage,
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
 * - moving：洞窟に入る・洞窟から出るため、別の部屋へつなぎ直しているところ
 */
export type NetStatus = "offline" | "connecting" | "online" | "failed" | "replaced" | "moving";

/** サーバーとのやりとりをまとめる（ブラウザ標準の WebSocket を使う） */
export class Network {
  status: NetStatus = "offline";
  /** 状態が変わったときに呼ばれる */
  onStatusChange: (status: NetStatus) => void = () => {};
  /** サーバーから全員の状態が届いたときに呼ばれる */
  onState: (state: WorldStateView, selfId: string) => void = () => {};
  /** 自分の持ち物の一覧と、持っているゴールドが届いたときに呼ばれる */
  onInventory: (items: readonly InventoryEntry[], gold: number) => void = () => {};
  /** 採取・採掘・釣りが始まったか、場所を使った結果、場所の記録、店の結果が届いたときに呼ばれる */
  onPoiStarted: (msg: PoiStartedMessage) => void = () => {};
  onPoiResult: (msg: PoiResultMessage) => void = () => {};
  onPoiState: (msg: PoiStateMessage) => void = () => {};
  onShardResult: (msg: ShardResultMessage) => void = () => {};
  onShardClaimResult: (msg: ShardClaimResultMessage) => void = () => {};
  onShopResult: (msg: ShopResultMessage) => void = () => {};
  /** 自分の装備が届いたときに呼ばれる */
  onEquipment: (view: EquipmentView) => void = () => {};
  /** 強化の結果が届いたときに呼ばれる */
  onEnhanceResult: (result: EnhanceResultMessage) => void = () => {};
  onCraftStarted: (result: CraftStartedMessage) => void = () => {};
  onCraftResult: (result: CraftResultMessage) => void = () => {};
  onCookStarted: (result: CookStartedMessage) => void = () => {};
  onCookResult: (result: CookResultMessage) => void = () => {};
  onBrewStarted: (result: BrewStartedMessage) => void = () => {};
  onBrewResult: (result: BrewResultMessage) => void = () => {};
  /** 触れた石碑の一覧と、石碑での移動の結果が届いたときに呼ばれる */
  onSteles: (msg: StelesMessage) => void = () => {};
  onWarpResult: (result: WarpResultMessage) => void = () => {};
  /** 転職の結果が届いたときに呼ばれる */
  onJobResult: (result: JobResultMessage) => void = () => {};
  /** スキルの操作（上げる・枠・振り直し）の結果が届いたときに呼ばれる。振り直しは onSkillReset にも届く */
  onSkillResult: (result: SkillResultMessage) => void = () => {};
  onSkillReset: (result: SkillResultMessage) => void = () => {};
  /** ステータスの操作（振る・振り直し）の結果が届いたときに呼ばれる。振り直しは onStatReset にも届く */
  onStatResult: (result: StatResultMessage) => void = () => {};
  onStatReset: (result: StatResultMessage) => void = () => {};
  /** 洞窟に入れたか・洞窟の様子・宝箱の中身・洞窟から出られたか・洞窟に入れない、が届いたときに呼ばれる */
  onCaveEnter: (result: CaveEnterMessage) => void = () => {};
  onCaveStatus: (status: CaveStatusMessage) => void = () => {};
  onChest: (chest: ChestMessage) => void = () => {};
  onCaveLeave: (result: CaveLeaveMessage) => void = () => {};
  onCaveDenied: () => void = () => {};
  /** 引き継ぎコードの発行の結果が届いたときに呼ばれる */
  onTransferCode: (msg: TransferCodeMessage) => void = () => {};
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

  /** url の server の path（ふだんは外の部屋。洞窟なら CAVE_PATH?id=…）へつなぐ */
  connect(url: string, path = WS_PATH): void {
    this.setStatus("connecting");
    const ws = new WebSocket(`${url}${path}`);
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
        syncServerTime(msg.serverTime);
        this.cache.clear();
        storeToken(msg.token);
        this.names = new Map([[msg.id, msg.name]]);
        this.onNames(this.names);
        this.setStatus("online");
      } else if (msg.type === "state" && this.selfId) {
        this.onState(this.cache.apply(msg), this.selfId);
      } else if (msg.type === "inventory") {
        this.onInventory(msg.items, msg.gold);
      } else if (msg.type === "poiStarted") {
        this.onPoiStarted(msg);
      } else if (msg.type === "poiResult") {
        this.onPoiResult(msg);
      } else if (msg.type === "poi") {
        this.onPoiState(msg);
      } else if (msg.type === "shardResult") {
        this.onShardResult(msg);
      } else if (msg.type === "shardClaimResult") {
        this.onShardClaimResult(msg);
      } else if (msg.type === "shopResult") {
        this.onShopResult(msg);
      } else if (msg.type === "equipment") {
        this.onEquipment(msg);
      } else if (msg.type === "enhanceResult") {
        this.onEnhanceResult(msg);
      } else if (msg.type === "craftStarted") {
        this.onCraftStarted(msg);
      } else if (msg.type === "craftResult") {
        this.onCraftResult(msg);
      } else if (msg.type === "cookStarted") {
        this.onCookStarted(msg);
      } else if (msg.type === "cookResult") {
        this.onCookResult(msg);
      } else if (msg.type === "brewStarted") {
        this.onBrewStarted(msg);
      } else if (msg.type === "brewResult") {
        this.onBrewResult(msg);
      } else if (msg.type === "steles") {
        this.onSteles(msg);
      } else if (msg.type === "warpResult") {
        this.onWarpResult(msg);
      } else if (msg.type === "skillResult") {
        this.onSkillResult(msg);
        if (msg.action === "reset") this.onSkillReset(msg);
      } else if (msg.type === "statResult") {
        this.onStatResult(msg);
        if (msg.action === "reset") this.onStatReset(msg);
      } else if (msg.type === "jobResult") {
        this.onJobResult(msg);
      } else if (msg.type === "caveEnter") {
        if (msg.ok) this.moving();
        this.onCaveEnter(msg);
      } else if (msg.type === "cave") {
        this.onCaveStatus(msg);
      } else if (msg.type === "chest") {
        this.onChest(msg);
      } else if (msg.type === "caveLeave") {
        if (msg.ok) this.moving();
        this.onCaveLeave(msg);
      } else if (msg.type === "caveDenied") {
        this.moving();
        this.onCaveDenied();
      } else if (msg.type === "transferCode") {
        this.onTransferCode(msg);
      } else if (msg.type === "names") {
        this.names = new Map(msg.names.map((n) => [n.id, n.name]));
        this.onNames(this.names);
      }
    });
    ws.addEventListener("close", (e) => {
      clearTimeout(timer);
      if (this.ws !== ws) return;
      console.warn(`[network] 切断されました code=${e.code}`);
      // 別の部屋へつなぎ直すために切れた（洞窟に入る・出る・洞窟に入れない）
      if (this.status === "moving" || e.code === CLOSE_CODE_TO_CAVE) return this.fail("moving");
      if (e.code === CLOSE_CODE_CAVE_DENIED) {
        this.fail("moving");
        this.onCaveDenied();
        return;
      }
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

  /** 料理を始める・ミニゲームの成績を送る。品質を決めるのは server */
  cookStart(recipe: DishId, count: number): void {
    if (this.online) this.send({ type: "cookStart", recipe, count });
  }

  cookFinish(scores: number[]): void {
    if (this.online) this.send({ type: "cookFinish", scores });
  }

  /** 調合を始める・色合わせの成績を送る。品質を決めるのは server */
  brewStart(recipe: PotionId, count: number): void {
    if (this.online) this.send({ type: "brewStart", recipe, count });
  }

  brewFinish(scores: number[]): void {
    if (this.online) this.send({ type: "brewFinish", scores });
  }

  /** 場所（採取・採掘・釣り・宝箱・女神像）を使う・採取や釣りを終える。何が手に入るかは server が決める */
  poiUse(poi: string): void {
    if (this.online) this.send({ type: "poiUse", poi });
  }

  shardPick(shard: string): void {
    if (this.online) this.send({ type: "shardPick", shard });
  }

  shardClaim(): void {
    if (this.online) this.send({ type: "shardClaim" });
  }

  poiFinish(): void {
    if (this.online) this.send({ type: "poiFinish" });
  }

  /** 店で買う・売る・持ち物を使う（ポーション）。やってよいかは server が決める */
  shopBuy(item: ItemId, count: number): void {
    if (this.online) this.send({ type: "shopBuy", item, count });
  }

  shopSell(item: ItemId, count: number): void {
    if (this.online) this.send({ type: "shopSell", item, count });
  }

  useItem(item: ItemId): void {
    if (this.online) this.send({ type: "useItem", item });
  }

  /** 転移の石碑で、別の石碑へ移動したいと伝える。移動してよいかは server が決める */
  warp(to: SteleId): void {
    if (this.online) this.send({ type: "warp", to });
  }

  /** 転職所の神官の近くで、職業を変えたいと伝える。変えてよいかは server が決める */
  /** 今の職業のスキルを1つ上げる */
  skillUp(id: string): void {
    if (this.online) this.send({ type: "skillUp", id });
  }

  /** slot 番目（0 から）の枠にスキルをセットする（null なら外す） */
  skillSlot(slot: number, id: string | null): void {
    if (this.online) this.send({ type: "skillSlot", slot, id });
  }

  /** 転職所の神官に、スキルの振り直しを頼む */
  skillReset(): void {
    if (this.online) this.send({ type: "skillReset" });
  }

  /** 今の職業のステータスにポイントを振る（add はステータスごとに足す数） */
  statAlloc(add: Partial<StatSave>): void {
    if (this.online) this.send({ type: "statAlloc", add });
  }

  /** 転職所の神官に、ステータスの振り直しを頼む */
  statReset(): void {
    if (this.online) this.send({ type: "statReset" });
  }

  changeJob(job: JobId): void {
    if (this.online) this.send({ type: "changeJob", job });
  }

  /** 引き継ぎコードを発行してもらう（前のコードは使えなくなる） */
  issueTransfer(): void {
    if (this.online) this.send({ type: "issueTransfer" });
  }

  /** ダンジョンの入口（D2 は船頭のそば）で、入りたいと伝える。入れるかは server が決める */
  enterCave(dungeon: DungeonId): void {
    if (this.online) this.send(dungeon === "d1" ? { type: "enterCave" } : { type: "enterCave", dungeon });
  }

  /** 洞窟の出口で、外に出たいと伝える。出られるかは server が決める */
  leaveCave(): void {
    if (this.online) this.send({ type: "leaveCave" });
  }

  /** 蔦の拘束を振りほどく（押すたびに送る。拘束されているかは server が見る） */
  struggle(): void {
    if (this.online) this.send({ type: "struggle" });
  }

  /** 別の部屋へつなぎ直すところ（このあと切れても「切れた」とは出さない） */
  private moving(): void {
    this.setStatus("moving");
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

  private fail(status: "failed" | "replaced" | "moving" = "failed"): void {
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
