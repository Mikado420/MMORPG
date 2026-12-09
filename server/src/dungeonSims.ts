import { DUNGEON_LAYOUTS, type DungeonId } from "@mmorpg/shared";
import { CaveSim } from "./caveSim.js";
import { GuardianSim } from "./guardianSim.js";
import type { RoomSimOptions } from "./roomSim.js";
import { RootSim } from "./rootSim.js";
import { RuinSim } from "./ruinSim.js";

/** そのダンジョンの中の計算を作る（D1 ゴブリンの洞窟・D2 湖底の遺跡・D3 古樹の根の迷宮・D4 守護神の戦いの場・D5 草原の小さな洞穴） */
export function createDungeonSim(dungeon: DungeonId, options: RoomSimOptions = {}): CaveSim {
  if (dungeon === "d2") return new RuinSim(options);
  if (dungeon === "d3") return new RootSim(options);
  if (dungeon === "d4") return new GuardianSim(options);
  if (dungeon === "d5") return new CaveSim(options, DUNGEON_LAYOUTS.d5);
  return new CaveSim(options);
}
