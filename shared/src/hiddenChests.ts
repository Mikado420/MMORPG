// 隠し宝箱 12 個（H7）。草原・風車の丘・王都のまわりの、茂みの中・岩の裏・崖の上など。
// 開けるしくみは今の宝箱（poi.ts の chest）と同じ（1人1回・server が中身を決める）。近づくと光るしるしが出る（client）

import type { ChestLoot } from "./poi.js";

/** 隠し宝箱 1 つぶん：地形図のマスの番号（poi.ts の id になる）と中身 */
export interface HiddenChestDef {
  col: number;
  row: number;
  loot: ChestLoot;
}

/** 近くまで来ると、宝箱の上にきらきらした光が出る距離（m。client の見た目だけ） */
export const HIDDEN_CHEST_SPARKLE_RANGE = 30;

export const HIDDEN_CHESTS: readonly HiddenChestDef[] = [
  { col: 734, row: 522, loot: { gold: 160, items: [{ item: "potion", count: 2 }] } },
  { col: 452, row: 562, loot: { gold: 120, items: [{ item: "herb", count: 4 }] } },
  { col: 334, row: 600, loot: { gold: 180, items: [{ item: "glow_moss", count: 2 }] } },
  { col: 890, row: 600, loot: { gold: 220, items: [{ item: "iron_ore", count: 2 }] } },
  { col: 812, row: 619, loot: { gold: 200, items: [{ item: "potion", count: 3 }] } },
  { col: 519, row: 638, loot: { gold: 140, items: [{ item: "orchard_fruit", count: 3 }] } },
  { col: 392, row: 697, loot: { gold: 150, items: [{ item: "herb", count: 5 }] } },
  { col: 598, row: 697, loot: { gold: 170, items: [{ item: "rock_salt", count: 3 }] } },
  { col: 860, row: 756, loot: { gold: 210, items: [{ item: "iron_ore", count: 3 }] } },
  { col: 694, row: 814, loot: { gold: 130, items: [{ item: "tide_shell", count: 3 }] } },
  { col: 480, row: 814, loot: { gold: 110, items: [{ item: "potion", count: 2 }, { item: "herb", count: 2 }] } },
  { col: 627, row: 856, loot: { gold: 190, items: [{ item: "glow_moss", count: 3 }] } },
];
