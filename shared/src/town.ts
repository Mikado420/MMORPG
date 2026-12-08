import { SPAWN_X, SPAWN_Z } from "./constants.js";
import { harborLines } from "./guardian.js";

// 王都の広場・建物・NPC のデータ（B3）。位置は広場の中心からの差（m）で書く。
// 建物と NPC は見た目だけで、当たり判定はない。NPC の文章もここにまとめる。

/** 広場の中心（噴水の位置）。出現位置・転移の石碑のすぐ北 */
export const PLAZA_X = SPAWN_X;
export const PLAZA_Z = SPAWN_Z + 18;
/** 噴水の水盤の半径（m） */
export const FOUNTAIN_RADIUS = 4.5;

/** 建物の種類（形・色で見分ける） */
export type BuildingKind = "guild" | "smithy" | "kitchen" | "alchemy" | "market" | "temple" | "house";

export interface BuildingDef {
  id: string;
  kind: BuildingKind;
  /** 建物の名前（近づくと頭の上に出す。民家は出さない） */
  name: string;
  /** 広場の中心からの位置（m） */
  dx: number;
  dz: number;
  /** 幅（正面に向かって横）・奥行き・壁の高さ（m） */
  w: number;
  d: number;
  h: number;
  /** 設定で減らすとき、小さい番号ほど残す（0 は必ず置く） */
  priority: number;
}

export const BUILDINGS: readonly BuildingDef[] = [
  { id: "guild", kind: "guild", name: "冒険者ギルド", dx: -46, dz: 14, w: 16, d: 12, h: 8, priority: 0 },
  { id: "smithy", kind: "smithy", name: "鍛冶場", dx: 46, dz: 14, w: 14, d: 11, h: 6, priority: 0 },
  { id: "kitchen", kind: "kitchen", name: "調理場", dx: -34, dz: 42, w: 11, d: 9, h: 5.5, priority: 0 },
  { id: "alchemy", kind: "alchemy", name: "調合室", dx: 34, dz: 42, w: 11, d: 9, h: 6, priority: 0 },
  { id: "temple", kind: "temple", name: "転職所", dx: 44, dz: -26, w: 12, d: 12, h: 8, priority: 0 },
  { id: "stall1", kind: "market", name: "市場", dx: -26, dz: -24, w: 6, d: 4, h: 3, priority: 0 },
  { id: "stall2", kind: "market", name: "", dx: -15, dz: -32, w: 6, d: 4, h: 3, priority: 1 },
  { id: "stall3", kind: "market", name: "", dx: 15, dz: -32, w: 6, d: 4, h: 3, priority: 1 },
  { id: "stall4", kind: "market", name: "", dx: 26, dz: -24, w: 6, d: 4, h: 3, priority: 2 },
  { id: "house1", kind: "house", name: "", dx: -62, dz: -6, w: 8, d: 7, h: 4.5, priority: 1 },
  { id: "house2", kind: "house", name: "", dx: 62, dz: -4, w: 8, d: 7, h: 4.5, priority: 2 },
  { id: "house3", kind: "house", name: "", dx: -58, dz: 38, w: 8, d: 7, h: 4.5, priority: 2 },
  { id: "house4", kind: "house", name: "", dx: 58, dz: 40, w: 8, d: 7, h: 4.5, priority: 3 },
  { id: "house5", kind: "house", name: "", dx: -20, dz: 62, w: 8, d: 7, h: 4.5, priority: 3 },
  { id: "house6", kind: "house", name: "", dx: 22, dz: 64, w: 8, d: 7, h: 4.5, priority: 3 },
  { id: "house7", kind: "house", name: "", dx: -66, dz: 16, w: 8, d: 7, h: 4.5, priority: 4 },
  { id: "house8", kind: "house", name: "", dx: -44, dz: -30, w: 8, d: 7, h: 4.5, priority: 4 },
];

/** 王都の港の船頭の id と、立つ場所（王都の南の砂浜。桟橋の陸の端） */
export const HARBOR_BOATMAN_ID = "harbor_boatman";
export const HARBOR_X = SPAWN_X + 4;
export const HARBOR_Z = SPAWN_Z - 136;

/**
 * NPC の役割（見た目の違いに使う）。fisher は湖畔の村の釣り具の店、boatman は桟橋の船頭、
 * herbalist は森の村の薬草の店、alchemist は森の村の調合室の人
 */
export type NpcRole = "receptionist" | "smith" | "priest" | "merchant" | "citizen" | "fisher" | "boatman" | "herbalist" | "alchemist" | "cook";

export interface NpcDef {
  id: string;
  name: string;
  role: NpcRole;
  /** 立つ場所（origin からの位置、m） */
  dx: number;
  dz: number;
  /** 位置の基準（m）。なければ王都の広場の中心。家のそばに立つ人は、ここを向く */
  origin?: { x: number; z: number };
  /** この距離までのあいだを歩き回る（m）。0 なら立ったまま */
  wander: number;
  /** 設定で減らすとき、小さい番号ほど残す（0 は必ず置く） */
  priority: number;
  /** 話しかけたときの言葉（順番に出る） */
  lines: readonly string[];
}

export const NPCS: readonly NpcDef[] = [
  {
    id: "receptionist", name: "ギルドの受付 ミーナ", role: "receptionist", dx: -38, dz: 6, wander: 0, priority: 0,
    lines: ["冒険者ギルドへようこそ！ご用があれば、いつでもお声がけくださいね。", "草原の外れに、スライムや角兎がたくさん出ています。まずは腕試しをどうぞ。"],
  },
  {
    id: "smith", name: "鍛冶屋の親方 ガルド", role: "smith", dx: 38, dz: 6, wander: 0, priority: 0,
    lines: ["おう、新入りか。武器も防具も、ここで鍛えてやるぜ。", "いい鉄は、いい素材から生まれる。魔物の落とし物を集めてきな。"],
  },
  {
    id: "cook", name: "調理場の料理人 ベル", role: "cook", dx: -34, dz: 34, wander: 0, priority: 0,
    lines: ["いらっしゃい！ここは王都の調理場よ。素材を持ってきたら、おいしく仕上げてあげる。", "食べると少しのあいだ強くなれるのよ。火加減がコツね。"],
  },
  {
    id: "alchemist", name: "調合室の調合師 ミルラ", role: "alchemist", dx: 34, dz: 34, wander: 0, priority: 0,
    lines: ["ようこそ、王都の調合室へ。薬草を持ってきたら、薬に仕上げてあげるわ。", "色をよく見て、ちょうどいい瞬間に止めるのがコツよ。腕が上がるほど、よく効く薬になるの。"],
  },
  {
    id: "priest", name: "転職所の神官 セラ", role: "priest", dx: 36, dz: -20, wander: 0, priority: 0,
    lines: ["迷える旅人よ。いつか、別の道を選ぶ日が来るでしょう。", "剣を極めるも、魔の道を歩むも、あなたの自由です。"],
  },
  {
    id: "merchant", name: "市場の商人 ロッタ", role: "merchant", dx: -24, dz: -18, wander: 0, priority: 0,
    lines: ["いらっしゃい！回復薬はいかが？", "魔物の落とし物や、採ってきた素材は、いい値で買い取るよ。"],
  },
  {
    // 王都の港（南の砂浜の桟橋）の船頭。守護獣を倒すと、第2大陸への航路の話をする（言葉は guardian.ts の harborLines）
    id: HARBOR_BOATMAN_ID, name: "港の船頭 ハル", role: "boatman", dx: HARBOR_X - PLAZA_X, dz: HARBOR_Z - PLAZA_Z, wander: 0, priority: 0,
    lines: harborLines(false),
  },
  {
    id: "citizen1", name: "町の人 トム", role: "citizen", dx: -12, dz: 12, wander: 14, priority: 0,
    lines: ["噴水の水はいつも澄んでいるんだ。ここで一休みするのが日課さ。", "南に見える白いお城が、この王都の自慢だよ。"],
  },
  {
    id: "citizen2", name: "町の人 リタ", role: "citizen", dx: 14, dz: -8, wander: 16, priority: 1,
    lines: ["市場の果物は、朝がいちばん新鮮よ。", "転移の石碑に触れておくと、遠くの街からも戻ってこられるんですって。"],
  },
  {
    id: "citizen3", name: "町の人 ヨハン", role: "citizen", dx: 4, dz: 34, wander: 18, priority: 2,
    lines: ["北の門を出て街道を進めば、陽だまりの草原だ。", "最近、街道の近くでも魔物を見かけるらしい。気をつけなよ。"],
  },
  {
    id: "citizen4", name: "町の子ども ポコ", role: "citizen", dx: -22, dz: -10, wander: 20, priority: 3,
    lines: ["ぼくも大きくなったら、冒険者になるんだ！", "鬼ごっこしてるの。つかまえてみる？"],
  },
  {
    id: "citizen5", name: "町の人 マルタ", role: "citizen", dx: 24, dz: 26, wander: 12, priority: 4,
    lines: ["調合室から、いい香りがしてくるでしょう？", "薬草は、森の村のほうがよく採れるって聞いたわ。"],
  },
];

/** NPC の立つ場所（m） */
export function npcSpot(def: NpcDef): { x: number; z: number } {
  return { x: (def.origin?.x ?? PLAZA_X) + def.dx, z: (def.origin?.z ?? PLAZA_Z) + def.dz };
}

/** NPC の見た目・動きの数値 */
export const NPC_CONFIG = {
  /** 話しかけられる距離（m） */
  talkRange: 4,
  /** 近づくと名前が出る距離（m） */
  nameRange: 22,
  /** 歩く速さ（m/秒）と、止まっている時間の範囲（秒） */
  walkSpeed: 1.1,
  pauseMin: 2,
  pauseMax: 6,
  /** 建物の名前が出る距離（m） */
  buildingNameRange: 36,
  /** 話しかけたあと、相手が離れたら言葉を閉じる距離（m） */
  closeRange: 7,
} as const;

/** 設定の倍率（0〜2。1 が標準）で、置く数を減らす。priority 0 は必ず残す */
export function pickByQuality<T extends { priority: number }>(list: readonly T[], quality: number): T[] {
  const maxPriority = Math.max(...list.map((d) => d.priority));
  const limit = Math.floor(maxPriority * Math.min(1, Math.max(0, quality)) + 1e-9);
  return list.filter((d) => d.priority <= limit);
}
