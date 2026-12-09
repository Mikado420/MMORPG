import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { EquipmentView, InventoryEntry, JobId, WorldStateView } from "@mmorpg/shared";
import type { Ground } from "./ground";
import type { NameTags } from "./nameTags";
import type { Network, NetStatus } from "./net/network";
import type { Notices } from "./notices";

/**
 * 画面の場所ごと（外の大陸・洞窟の中）に違うところ。
 * 地面・景色・その場所だけの画面（鍛冶・石碑・洞窟の出入り）を受け持つ。
 * キャラ・敵・アイテム・HUD など共通のものは main.ts が作る
 */
export interface GameMode {
  /** キャラが立つ地面 */
  ground: Ground;
  /** 大陸の高さデータ（地図の絵を作るのに使う。洞窟の中にはない） */
  heights?: Float32Array;
  /** server の位置が届くまで立っておく場所 */
  start: { x: number; z: number };
  /** 倒れたあとに復活する場所の名前（倒れたときの表示に使う） */
  respawnPlace: string;
  /** カメラの見下ろす角度と距離（なければ外の大陸のまま） */
  camera?: { beta: number; distance: number; targetHeight?: number };
  /** 最初の描画の前に呼ぶ（キャラのまわりの地形を用意する） */
  prepare?(x: number, z: number): void;
  /** ミストドラゴンのそばの霧の濃さ（0〜1）を毎フレーム update の前に知らせる（外の大陸だけ使う） */
  setMist?(level: number): void;
  /** 毎フレーム呼ぶ（カメラを動かしたあと） */
  update(dt: number, player: Vector3, camera: Vector3): void;
  /** 頭の上の名前（NPC・場所の名前）を出す */
  showNames(tags: NameTags, camera: Vector3): void;
  /** その場所だけのメッセージを受け取るようにする */
  attach(net: Network, notices: Notices): void;
  onInventory(items: readonly InventoryEntry[], gold: number): void;
  onEquipment(view: EquipmentView): void;
  /** 自分の職業と、今の職業のレベル（状態が届くたびに呼ぶ） */
  onSelf?(self: { job: JobId; level: number }): void;
  onStatus(status: NetStatus): void;
  /** 部屋の状態が届くたびに呼ぶ（守護獣の戦いの場が、守護獣の向き・縛られた人の位置に使う） */
  onWorld?(state: WorldStateView, selfId: string): void;
}
