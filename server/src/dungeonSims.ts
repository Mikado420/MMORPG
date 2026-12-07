import type { DungeonId } from "@mmorpg/shared";
import { CaveSim } from "./caveSim.js";
import type { RoomSimOptions } from "./roomSim.js";
import { RuinSim } from "./ruinSim.js";

/** そのダンジョンの中の計算を作る（D1 ゴブリンの洞窟・D2 湖底の遺跡） */
export function createDungeonSim(dungeon: DungeonId, options: RoomSimOptions = {}): CaveSim {
  return dungeon === "d2" ? new RuinSim(options) : new CaveSim(options);
}
