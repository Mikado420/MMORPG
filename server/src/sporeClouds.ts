// ポイズンスポアの雲（C7）：マッシドが倒れた場所にしばらく残り、中にいる人を毒にする。server だけで使う。
// client は、マッシドが倒れたのを見て、同じ場所・同じ時間だけ雲を見せる。
// マッシドキングの胞子撒き（C8）も、作動した床の仕掛けの場所に雲を残す（client は仕掛けが消えたのを見て出す）

import { PLAYER_RADIUS, type EnemyDef } from "@mmorpg/shared";
import type { AiPlayer } from "./enemyTypes.js";

interface Cloud {
  x: number;
  z: number;
  radius: number;
  /** 残りの時間（秒） */
  left: number;
}

export class SporeClouds {
  private list: Cloud[] = [];

  /** 倒れた敵が胞子を撒く敵なら、その場所に雲を出す */
  add(def: EnemyDef, x: number, z: number): void {
    if (def.spores) this.addAt(x, z, def.spores.radius, def.spores.sec);
  }

  /** (x, z) に、半径 radius（m）の雲を sec（秒）出す（マッシドキングの胞子撒き） */
  addAt(x: number, z: number, radius: number, sec: number): void {
    this.list.push({ x, z, radius, left: sec });
  }

  /** 時間を進め、雲の中にいる（生きている）人の id を返す */
  tick(dt: number, players: readonly AiPlayer[]): string[] {
    if (this.list.length === 0) return [];
    const inside = new Set<string>();
    for (const c of this.list) {
      for (const p of players) {
        if (p.hp > 0 && Math.hypot(p.x - c.x, p.z - c.z) <= c.radius + PLAYER_RADIUS) inside.add(p.id);
      }
      c.left -= dt;
    }
    this.list = this.list.filter((c) => c.left > 0);
    return [...inside];
  }

  /** テスト用：今ある雲の数 */
  get count(): number {
    return this.list.length;
  }
}
