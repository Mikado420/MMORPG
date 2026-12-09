// 敵の出現場所（王都の北門の外に広がる草原）。数値はまだ仮。あとで調整する。
// 座標は m（x：東、z：北）。王都の中心は (SPAWN_X, SPAWN_Z)、北門の外のかかしは (SCARECROW_X, SCARECROW_Z)

import { SCARECROW_X, SCARECROW_Z } from "./constants.js";
import type { EnemyKind } from "./enemyDefs.js";
import { GORGE_CAMPS } from "./gorgeEnemies.js";
import { SANCTUARY_CAMPS } from "./sanctuaryEnemies.js";
import { NIGHT_CAMPS } from "./nightEnemies.js";
import { colToWorld, rowToWorld } from "./terrain.js";

/** 敵の群れ1つぶん（同じ種類・同じレベルの敵が、中心のまわりに並ぶ） */
export interface EnemyCamp {
  kind: EnemyKind;
  level: number;
  x: number;
  z: number;
  /** 何体いるか */
  count: number;
  /** 中心から、それぞれの出現位置までの距離（m）。1体なら中心に置く */
  spread: number;
  /** 王都の方を向かせるなど、最初の向き（ラジアン。0 で北） */
  facing?: number;
  /** 群れの番号を、ほかの行と同じにしたいとき（洞窟の広間ごとにまとめる）。なければ行ごとに別の群れ */
  group?: number;
}

/** 敵1体ぶんの出現位置 */
export interface EnemySpawn {
  /** 敵の id（出現位置ごとに決まり、倒されて戻ってきても同じ） */
  id: string;
  kind: EnemyKind;
  level: number;
  x: number;
  z: number;
  facing: number;
  /** 群れの番号（同じ群れは一緒に動く） */
  camp: number;
  /** 群れの中の持ち場の角度（ラジアン。囲む敵が回り込む向きに使う） */
  slot: number;
}

/** 第1大陸・草原の敵の群れ（王都に近いほど弱い） */
export const ENEMY_CAMPS: readonly EnemyCamp[] = [
  // 訓練用のかかし（王都の北門の外。南を向く）
  { kind: "scarecrow", level: 1, x: SCARECROW_X, z: SCARECROW_Z, count: 1, spread: 0, facing: Math.PI },
  // 草原スライム
  { kind: "slime", level: 1, x: -30, z: -570, count: 3, spread: 3 },
  { kind: "slime", level: 2, x: 45, z: -555, count: 3, spread: 3 },
  { kind: "slime", level: 3, x: -55, z: -505, count: 4, spread: 3.5 },
  { kind: "slime", level: 4, x: 25, z: -480, count: 3, spread: 3 },
  // アルミラ（1体ずつ）
  { kind: "rabbit", level: 2, x: 75, z: -590, count: 1, spread: 0 },
  { kind: "rabbit", level: 3, x: -85, z: -560, count: 1, spread: 0 },
  { kind: "rabbit", level: 4, x: 70, z: -510, count: 1, spread: 0 },
  { kind: "rabbit", level: 5, x: -15, z: -450, count: 1, spread: 0 },
  { kind: "rabbit", level: 6, x: 100, z: -460, count: 1, spread: 0 },
  // ---- 風車の丘（B6）。草原の東の外れから丘の奥へ、だんだん強くなる ----
  // ハウンド（草原の外れと丘。群れで囲む）
  { kind: "wild_dog", level: 5, x: 200, z: -560, count: 3, spread: 3 },
  { kind: "wild_dog", level: 6, x: 250, z: -400, count: 3, spread: 3 },
  { kind: "wild_dog", level: 7, x: 330, z: -320, count: 4, spread: 3.5 },
  { kind: "wild_dog", level: 8, x: 530, z: -570, count: 3, spread: 3 },
  // ワイルドボア（1頭ずつ。畑のまわり）
  { kind: "boar", level: 7, x: 300, z: -480, count: 1, spread: 0 },
  { kind: "boar", level: 8, x: 480, z: -520, count: 1, spread: 0 },
  { kind: "boar", level: 9, x: 570, z: -380, count: 1, spread: 0 },
  { kind: "boar", level: 9, x: 460, z: -310, count: 1, spread: 0 },
  { kind: "boar", level: 10, x: 640, z: -320, count: 1, spread: 0 },
  // ゴブリン（丘の北東。洞窟の岩山へ向かう道のまわり）
  { kind: "goblin", level: 8, x: 590, z: -220, count: 3, spread: 3 },
  { kind: "goblin", level: 9, x: 680, z: -200, count: 3, spread: 3 },
  { kind: "goblin", level: 10, x: 620, z: -140, count: 3, spread: 3 },
  { kind: "goblin", level: 11, x: 700, z: -260, count: 4, spread: 3.5 },
  // フィールドボス「キングボア」（丘の東をうろつく）
  { kind: "boar_king", level: 14, x: 760, z: -330, count: 1, spread: 0 },
  // ---- 鏡の湖（C5）。南の湿地から東・北の岸へ、だんだん強くなる。湖畔の村と桟橋のまわりには置かない ----
  // レイクトード（湿地と南・東の岸）
  { kind: "lake_frog", level: 9, x: -640, z: -230, count: 2, spread: 3 },
  { kind: "lake_frog", level: 10, x: -575, z: -175, count: 1, spread: 0 },
  { kind: "lake_frog", level: 11, x: -520, z: -110, count: 2, spread: 3 },
  { kind: "lake_frog", level: 12, x: -810, z: -150, count: 1, spread: 0 },
  { kind: "lake_frog", level: 13, x: -440, z: -60, count: 2, spread: 3 },
  { kind: "lake_frog", level: 15, x: -368, z: 28, count: 1, spread: 0 },
  { kind: "lake_frog", level: 16, x: -932, z: 362, count: 1, spread: 0 },
  // アギト（岸の近くの水の中。西岸の釣り場の前にも1匹）
  { kind: "giant_catfish", level: 12, x: -579, z: -99, count: 1, spread: 0 },
  { kind: "giant_catfish", level: 14, x: -891, z: -33, count: 1, spread: 0 },
  { kind: "giant_catfish", level: 15, x: -429, z: -31, count: 1, spread: 0 },
  { kind: "giant_catfish", level: 17, x: -363, z: 120, count: 1, spread: 0 },
  // 水の精霊（東と北の岸。2体ずつ）
  { kind: "water_spirit", level: 14, x: -345, z: 235, count: 2, spread: 3 },
  { kind: "water_spirit", level: 16, x: -432, z: 428, count: 2, spread: 3 },
  { kind: "water_spirit", level: 18, x: -568, z: 535, count: 2, spread: 3 },
  { kind: "water_spirit", level: 20, x: -755, z: 565, count: 2, spread: 3 },
  { kind: "water_spirit", level: 21, x: -836, z: 518, count: 1, spread: 0 },
  // ---- 古樹の森（C7）。南の森の縁から北の古樹のほうへ、だんだん強くなる。森の村と石碑のまわりには置かない ----
  // 位置は地形図のマスの番号（列, 行）から求める
  ...forest("forest_wolf", 14, 430, 400, 3),
  ...forest("forest_wolf", 15, 590, 420, 3),
  ...forest("forest_wolf", 16, 360, 380, 3),
  ...forest("forest_wolf", 18, 660, 300, 3),
  ...forest("forest_wolf", 19, 420, 250, 3),
  ...forest("forest_wolf", 21, 600, 200, 4),
  ...forest("forest_wolf", 23, 300, 180, 4),
  // マッシド（2体ずつ寄り集まる）
  ...forest("poison_shroom", 17, 460, 380, 2),
  ...forest("poison_shroom", 19, 380, 300, 2),
  ...forest("poison_shroom", 20, 560, 250, 2),
  ...forest("poison_shroom", 22, 450, 180, 2),
  ...forest("poison_shroom", 24, 620, 150, 1),
  ...forest("poison_shroom", 26, 350, 130, 2),
  // トレント（1体ずつ。森の奥ほど強い）
  ...forest("treant", 21, 540, 370, 1),
  ...forest("treant", 24, 420, 210, 1),
  ...forest("treant", 25, 300, 240, 1),
  ...forest("treant", 27, 520, 150, 1),
  ...forest("treant", 29, 480, 95, 1),
  // ---- 霧の渓谷（D2）。森の村から東の橋を渡り、坂を登った高台と、吊り橋の西の崖の上 ----
  ...GORGE_CAMPS,
  // ---- 守護神の聖域（D3）。結界の西から窪地へ。結界の中なので、中ボス3体を倒した人だけが来る ----
  ...SANCTUARY_CAMPS,
  // ---- 夜の敵（E6）。夜だけ現れ、朝になると消える ----
  ...NIGHT_CAMPS,
];

/** 森の群れ1つぶん（地形図のマスの番号で置く） */
function forest(kind: EnemyKind, level: number, col: number, row: number, count: number): EnemyCamp[] {
  return [{ kind, level, x: colToWorld(col), z: rowToWorld(row), count, spread: count > 1 ? 3 : 0 }];
}

/** group で決めた群れの番号は、行ごとの番号と重ならないよう、この数から始める */
const CAMP_GROUP_BASE = 1000;

/** 群れの一覧を、1体ずつの出現位置に直す（いつも同じ結果になる） */
export function expandCamps(camps: readonly EnemyCamp[] = ENEMY_CAMPS): EnemySpawn[] {
  const list: EnemySpawn[] = [];
  const perKind = new Map<EnemyKind, number>();
  camps.forEach((c, camp) => {
    for (let i = 0; i < c.count; i++) {
      const n = (perKind.get(c.kind) ?? 0) + 1;
      perKind.set(c.kind, n);
      const a = (i / c.count) * Math.PI * 2;
      const r = c.count > 1 ? c.spread : 0;
      list.push({
        id: `${c.kind}-${n}`,
        kind: c.kind,
        level: c.level,
        x: c.x + Math.sin(a) * r,
        z: c.z + Math.cos(a) * r,
        // 向きが決まっていなければ、外側を向かせる
        facing: c.facing ?? a,
        camp: c.group !== undefined ? CAMP_GROUP_BASE + c.group : camp,
        slot: a,
      });
    }
  });
  return list;
}
