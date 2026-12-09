import { DUNGEON_LAYOUTS, type CaveStatusMessage } from "@mmorpg/shared";
import { CaveSim } from "./caveSim.js";
import type { FloorTraps } from "./floorTraps.js";
import type { RoomSimOptions } from "./roomSim.js";

/**
 * D3 古樹の根の迷宮の中の計算。洞窟と同じ仕組み（CaveSim）に、マッシドキングの技を足す：
 * - 胞子撒き：王が戦っているあいだ、決まった間隔で、狙える人の足元とまわりの広い範囲に胞子の印を出す。
 *   少したつと作動して、上にいる人に当たり、その場所にポイズンスポアの雲が残る（floorTraps.ts）
 * - 分身：王は戦っているあいだ分身を呼ぶ（手下を呼ぶ仕組み。enemies.ts）。王が倒れると、残った分身も消える
 */
export class RootSim extends CaveSim {
  private readonly traps: FloorTraps;

  constructor(options: RoomSimOptions = {}) {
    super(options, DUNGEON_LAYOUTS.d3);
    this.traps = this.createFloorTraps();
  }

  override tick(deltaMs: number): void {
    super.tick(deltaMs);
    this.traps.tick(deltaMs / 1000);
    if (this.cleared) this.enemies.dismissSummons();
  }

  protected override statusExtra(): Partial<CaveStatusMessage> {
    return { traps: this.traps.positions() };
  }
}
