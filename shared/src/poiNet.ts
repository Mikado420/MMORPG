import type { InventoryEntry, ItemId } from "./items.js";
import type { PoiFailReason } from "./poi.js";
import type { ShopId, ShopOutcome } from "./shop.js";

// 採取・採掘・釣り・宝箱・祈り・店・回復薬のメッセージ（net.ts の ClientMessage・ServerMessage に含まれる）

// ---- client → server ----

/** 場所を使う。宝箱・女神像はすぐ結果が返り、採取・採掘・釣りは始まる（poiStarted が返る） */
export interface PoiUseMessage {
  type: "poiUse";
  poi: string;
}

/** 採取・採掘・釣りを終える（採取・採掘は待ち時間のあと、釣りは合図が出たときに押す）。結果は server が決める */
export interface PoiFinishMessage {
  type: "poiFinish";
}

/** 店で買う・売る（店の近くでだけ受け付ける） */
export interface ShopBuyMessage {
  type: "shopBuy";
  item: ItemId;
  count: number;
}

export interface ShopSellMessage {
  type: "shopSell";
  item: ItemId;
  count: number;
}

/** 持ち物を使う（回復薬・解毒薬。使えるものは USABLE_ITEMS） */
export interface UseItemMessage {
  type: "useItem";
  item: ItemId;
}

// ---- server → client ----

/** 採取・採掘・釣りが始まったか。sec は採取・採掘にかかる時間、wait は釣りで合図が出るまでの時間（秒。始まってから） */
export type PoiStartedMessage = { type: "poiStarted"; poi: string } & (
  | { ok: true; kind: "gather" | "mine" | "fish"; sec: number; wait: number }
  | { ok: false; reason: PoiFailReason }
);

/** 場所を使った結果（頼んだ人にだけ届く）。bless は祈ったときの強化の残り時間（秒）、mp は精霊の泉で回復した MP */
export type PoiResultMessage = { type: "poiResult"; poi: string } & (
  | { ok: true; kind: "gather" | "mine" | "fish" | "chest" | "sight"; items: InventoryEntry[]; gold: number; bless?: number; mp?: number }
  | { ok: false; reason: PoiFailReason }
);

/** 場所の、その人の記録（自分にだけ届く。入室したときと、変わったときに届く）。時間は残りの秒数 */
export interface PoiStateMessage {
  type: "poi";
  /** 開けた宝箱 */
  opened: string[];
  /** まだ使えない場所と、あと何秒で使えるか */
  cooldowns: Record<string, number>;
  /** 女神像の強化の残り時間（秒。0 なら強化なし） */
  bless: number;
}

/** 店の売り買いの結果（頼んだ人にだけ届く） */
export type ShopResultMessage = { type: "shopResult"; shop: ShopId | null } & ShopOutcome;
