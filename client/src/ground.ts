/**
 * キャラが立つ地面（外の大陸の地形、または洞窟の床）。
 * 立つ高さと、入れる場所の判定（server と同じ式）を返す
 */
export interface Ground {
  /** キャラが立つ高さ（足元、m） */
  standHeight(x: number, z: number): number;
  /** その場所に立てるか（client の予測に使う。server と同じ式） */
  walkable(x: number, z: number, fromX?: number, fromZ?: number): boolean;
  /** カメラがその点（世界の位置）に来ると、建物の壁の中になるか（なければ、さえぎるものはない） */
  viewBlocked?(x: number, y: number, z: number): boolean;
}
