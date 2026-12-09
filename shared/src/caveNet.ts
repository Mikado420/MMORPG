import type { CaveEnterFailReason, CaveLeaveFailReason } from "./cave.js";
import type { RecipeId } from "./craft.js";
import type { DungeonId } from "./dungeons.js";
import type { GuardianMove } from "./guardianEnemies.js";
import type { InventoryEntry } from "./items.js";

// 洞窟（D1 ゴブリンの洞窟・D2 湖底の遺跡・D3 古樹の根の迷宮）の出入りと、洞窟の中だけで届くメッセージ。
// 洞窟の部屋は外の部屋と別の Durable Object で、client は画面ごと読み込み直してつなぎ直す

// ---- client → server ----

/** 洞窟の入口（D2 は湖畔の村の船頭のそば）で、入りたいと伝える（入口の近くでだけ受け付ける） */
export interface EnterCaveMessage {
  type: "enterCave";
  /** どのダンジョンか（付いていなければ D1 ゴブリンの洞窟） */
  dungeon?: DungeonId;
}

/** 洞窟の出口（ゴブリンロードを倒したあとは、最奥の帰り道の光でも）で、外に出たいと伝える */
export interface LeaveCaveMessage {
  type: "leaveCave";
}

/** 蔦の拘束を振りほどく（PC はスペース、スマホは「振りほどく」ボタンを押すたびに送る。拘束されていなければ何もしない） */
export interface StruggleMessage {
  type: "struggle";
}

// ---- server → client ----

/** 大樹の守護神の戦いの様子（D4 だけ。変わったときに届く） */
export interface GuardianStatus {
  /** 今の段階（1〜3。HP 100〜70%・70〜40%・40〜0%） */
  phase: 1 | 2 | 3;
  /** 次に出す（構えている）ふつうの技 */
  move: GuardianMove;
  /** 角が光っている（森の咆哮の構え）。咆哮までの残り秒（光っていなければ 0） */
  roar: number;
  /** 咆哮が終わった回数（増えたら、その瞬間に咆哮が響いた） */
  roars: number;
  /** 蔦に拘束されている人の id */
  bound: string[];
}

/**
 * 洞窟に入れたか（頼んだ人にだけ届く）。ok なら、外の部屋はこの接続を切るので、
 * client は洞窟の部屋（CAVE_PATH?id=cave）へつなぎ直す。記録はその洞窟に預けられている
 */
export type CaveEnterMessage = { type: "caveEnter" } & ({ ok: true; cave: string } | { ok: false; reason: CaveEnterFailReason });

/** 洞窟の今の様子（洞窟の中の人にだけ届く。入ったときと、変わったときに届く） */
export interface CaveStatusMessage {
  type: "cave";
  /** ゴブリンロードを倒したか（宝箱と、最奥の帰り道の光が出る） */
  cleared: boolean;
  /** 自分が宝箱を開けたか */
  opened: boolean;
  /** D2 だけ：仕掛け扉ごとの、開いているか（同じ番号のスイッチが踏まれたら開く） */
  doors?: boolean[];
  /**
   * D2・D3 だけ：起動している床の仕掛け（D3 はマッシドキングの胞子撒き）の位置（x, z, x, z, …）。
   * 消えたら、その場所で仕掛けが作動した（D3 は、そこにポイズンスポアの雲が残る）
   */
  traps?: number[];
  /** 中ボスを倒したあとだけ：自分が中ボスを倒したダンジョン（これまでの記録。聖域の結界に使う） */
  bosses?: DungeonId[];
  /** D4 だけ：大樹の守護神の戦いの様子 */
  guardian?: GuardianStatus;
}

/** 宝箱を開けて手に入れたもの（開けた人にだけ届く）。recipe は覚えたレシピ（もう全部覚えていたら付かない） */
export interface ChestMessage {
  type: "chest";
  items: InventoryEntry[];
  recipe?: RecipeId;
}

/**
 * 洞窟から出られたか（頼んだ人にだけ届く）。ok なら、記録はもう外の部屋に返してあるので、
 * client は外の部屋へつなぎ直す（洞窟の入口の前に立つ）
 */
export type CaveLeaveMessage = { type: "caveLeave" } & ({ ok: true } | { ok: false; reason: CaveLeaveFailReason });

/** 洞窟の部屋に入れない（記録がその洞窟に預けられていない）。このあと接続は切れるので、外の部屋へ戻る */
export interface CaveDeniedMessage {
  type: "caveDenied";
}
