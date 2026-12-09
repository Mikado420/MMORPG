import type { InventoryEntry, ItemId } from "./items.js";
import type { PoiFailReason } from "./poi.js";
import type { RingTouchResult } from "./plainsSites.js";

/** 風の欠片を拾えなかった・ごほうびをもらえなかった理由 */
export type ShardFailReason = "dead" | "far" | "unknown" | "taken" | "none" | "bag";
import type { ShopId, ShopOutcome } from "./shop.js";

// 採取・採掘・釣り・宝箱・祈り・店・ポーションのメッセージ（net.ts の ClientMessage・ServerMessage に含まれる）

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

/** 持ち物を使う（薬・料理。使えるものは isUsableItem） */
export interface UseItemMessage {
  type: "useItem";
  item: ItemId;
}

/** 風の欠片を拾う（近くでだけ受け付ける。二度は拾えない） */
export interface ShardPickMessage {
  type: "shardPick";
  shard: string;
}

/** 冒険者ギルドの受付で、風の欠片のごほうびをもらう（受付の近くでだけ受け付ける） */
export interface ShardClaimMessage {
  type: "shardClaim";
}

// ---- server → client ----

/** 採取・採掘・釣りが始まったか。sec は採取・採掘にかかる時間、wait は釣りで合図が出るまでの時間（秒。始まってから） */
export type PoiStartedMessage = { type: "poiStarted"; poi: string } & (
  | { ok: true; kind: "gather" | "mine" | "fish"; sec: number; wait: number }
  | { ok: false; reason: PoiFailReason }
);

/** 場所を使った結果（頼んだ人にだけ届く）。bless は祈ったときの強化の残り時間（秒）、mp は精霊の泉で回復した MP、ring は石の環の石柱に触れた結果 */
export type PoiResultMessage = { type: "poiResult"; poi: string } & (
  | { ok: true; kind: "gather" | "mine" | "fish" | "chest" | "sight"; items: InventoryEntry[]; gold: number; bless?: number; mp?: number; ring?: RingTouchResult }
  | { ok: false; reason: PoiFailReason }
);

/** 風の欠片を拾った結果（頼んだ人にだけ届く）。count は拾った数 */
export type ShardResultMessage = { type: "shardResult"; shard: string } & ({ ok: true; count: number } | { ok: false; reason: ShardFailReason });

/** 風の欠片のごほうびをもらった結果（頼んだ人にだけ届く）。reward は何個のごほうびか、text は中身の説明 */
export type ShardClaimResultMessage = { type: "shardClaimResult" } & (
  | { ok: true; reward: number; text: string; gold: number; items: InventoryEntry[] }
  | { ok: false; reason: ShardFailReason }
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
  /** 拾った風の欠片 */
  shards: string[];
  /** もらった風の欠片のごほうび（10・20・30） */
  shardRewards: number[];
  /** 古い石の環を解いたか（地下への階段が開いているか） */
  ring: boolean;
}

/** 店の売り買いの結果（頼んだ人にだけ届く） */
export type ShopResultMessage = { type: "shopResult"; shop: ShopId | null } & ShopOutcome;
