import {
  DUNGEON_LAYOUTS,
  closedRuinDoors,
  isRuinWalkable,
  ruinSwitchAt,
  type CaveStatusMessage,
} from "@mmorpg/shared";
import { CaveSim } from "./caveSim.js";
import type { FloorTraps } from "./floorTraps.js";
import type { PlayerSim } from "./playerSim.js";
import type { RoomSimOptions } from "./roomSim.js";

/**
 * D2 湖底の遺跡の中の計算。洞窟と同じ仕組み（CaveSim）に、次のものを足す：
 * - 仕掛け扉：床のスイッチを踏むと、同じ番号の扉が開く（開いたら閉じない）。閉じた扉の中には誰も入れない
 * - 床の仕掛け：遺跡の番人が戦っているあいだ、決まった間隔で、狙える人の足元とまわりの床の仕掛けを起動する。
 *   少したつと作動して、上にいる人に当たる（floorTraps.ts）
 */
export class RuinSim extends CaveSim {
  /** 扉ごとの、開いているか */
  private readonly doors: boolean[];
  private readonly traps: FloorTraps;

  constructor(options: RoomSimOptions = {}) {
    const doors = closedRuinDoors();
    super(options, DUNGEON_LAYOUTS.d2, (x, z) => isRuinWalkable(x, z, doors));
    this.doors = doors;
    this.traps = this.createFloorTraps();
  }

  /** 扉ごとの、開いているか（テスト用に写しを返す） */
  doorStates(): boolean[] {
    return [...this.doors];
  }

  /** スイッチを踏んだら扉を開ける。そのあと、洞窟と同じく宝箱を見る */
  protected override afterPlayerStep(id: string, sim: PlayerSim): void {
    const i = ruinSwitchAt(sim.move.x, sim.move.z);
    if (i >= 0 && !this.doors[i]) {
      this.doors[i] = true;
      this.markAllStatus();
    }
    super.afterPlayerStep(id, sim);
  }

  override tick(deltaMs: number): void {
    super.tick(deltaMs);
    this.traps.tick(deltaMs / 1000);
  }

  protected override statusExtra(): Partial<CaveStatusMessage> {
    return { doors: [...this.doors], traps: this.traps.positions() };
  }
}
