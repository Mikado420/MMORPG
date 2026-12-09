import { SPAWN_X, SPAWN_Z } from "./constants.js";
import { harborLines } from "./guardian.js";

// 王都の広場・名前のある建物・NPC のデータ。位置は広場の中心からの差（m）で書く。
// 建物の配置は capitalLayout.ts の街の作りに合わせる。建物・露店・城壁の当たり判定は capitalCollision.ts。
// NPC の文章もここにまとめる。

/** 広場の中心（噴水の位置）。出現位置・転移の石碑のすぐ北 */
export const PLAZA_X = SPAWN_X;
export const PLAZA_Z = SPAWN_Z + 18;
/** 噴水の水盤の半径（m） */
export const FOUNTAIN_RADIUS = 4.5;

/** 建物の種類（形・色で見分ける） */
export type BuildingKind = "guild" | "smithy" | "kitchen" | "alchemy" | "market" | "temple";

export interface BuildingDef {
  id: string;
  kind: BuildingKind;
  /** 建物の名前（近づくと頭の上に出す。露店は最初の1軒だけ出す） */
  name: string;
  /** 広場の中心からの位置（m） */
  dx: number;
  dz: number;
  /** 幅（正面に向かって横）・奥行き・壁の高さ（m） */
  w: number;
  d: number;
  h: number;
  /** 正面の向き（ラジアン。0 が北、π/2 が東） */
  yaw: number;
}

const NORTH = 0;
const EAST = Math.PI / 2;
const SOUTH = Math.PI;
const WEST = -Math.PI / 2;
/** 王都の中心からの差（capitalLayout.ts の書き方）を、広場の中心からの差に直す */
const PZ = PLAZA_Z - SPAWN_Z;

/** 市場の露店（北の列は南向き、南の列は北向きに5軒ずつ） */
const STALLS: BuildingDef[] = [-112, -100, -88, -76, -64].flatMap((x, i) => [
  { id: `stall${i * 2 + 1}`, kind: "market" as const, name: i === 4 ? "市場" : "", dx: x, dz: 20 - PZ, w: 6, d: 4, h: 3, yaw: SOUTH },
  { id: `stall${i * 2 + 2}`, kind: "market" as const, name: "", dx: x, dz: -6 - PZ, w: 6, d: 4, h: 3, yaw: NORTH },
]);

export const BUILDINGS: readonly BuildingDef[] = [
  // 広場に面した冒険者ギルド（西）と転職所の神殿（東）
  { id: "guild", kind: "guild", name: "冒険者ギルド", dx: -42, dz: 24 - PZ, w: 18, d: 14, h: 12, yaw: EAST },
  { id: "temple", kind: "temple", name: "転職所", dx: 42, dz: 24 - PZ, w: 16, d: 16, h: 11, yaw: WEST },
  // 東の職人街
  { id: "smithy", kind: "smithy", name: "鍛冶場", dx: 70, dz: 24 - PZ, w: 15, d: 11, h: 7, yaw: SOUTH },
  { id: "kitchen", kind: "kitchen", name: "調理場", dx: 98, dz: 24 - PZ, w: 12, d: 10, h: 6.5, yaw: SOUTH },
  { id: "alchemy", kind: "alchemy", name: "調合室", dx: 84, dz: -8 - PZ, w: 12, d: 10, h: 7, yaw: NORTH },
  // 西の市場
  ...STALLS,
];

/** 王都の港の船頭の id と、立つ場所（城の丘の崖の下の浜。港への坂道の下の端で、桟橋の陸の端） */
export const HARBOR_BOATMAN_ID = "harbor_boatman";
export const HARBOR_X = SPAWN_X + 140;
export const HARBOR_Z = SPAWN_Z - 133;

/**
 * NPC の役割（見た目の違いに使う）。fisher は湖畔の村の釣り具の店、boatman は桟橋の船頭、
 * herbalist は森の村のハーブの店、alchemist は森の村の調合室の人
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
  /** 立っているときの向き（ラジアン。0 が北）。なければ広場・村の中心を向く */
  yaw?: number;
  /** 話しかけたときの言葉（順番に出る） */
  lines: readonly string[];
}

export const NPCS: readonly NpcDef[] = [
  {
    id: "receptionist", name: "ギルドの受付 ミーナ", role: "receptionist", dx: -31, dz: 24 - PZ, wander: 0, priority: 0,
    lines: ["冒険者ギルドへようこそ！ご用があれば、いつでもお声がけくださいね。", "草原の外れに、スライムやアルミラがたくさん出ています。まずは腕試しをどうぞ。"],
  },
  {
    id: "smith", name: "鍛冶屋の親方 ガルド", role: "smith", dx: 70, dz: 14 - PZ, wander: 0, priority: 0, yaw: SOUTH,
    lines: ["おう、新入りか。武器も防具も、ここで鍛えてやるぜ。", "いい鉄は、いい素材から生まれる。魔物の落とし物を集めてきな。"],
  },
  {
    id: "cook", name: "調理場の料理人 ベル", role: "cook", dx: 98, dz: 14 - PZ, wander: 0, priority: 0, yaw: SOUTH,
    lines: ["いらっしゃい！ここは王都の調理場よ。素材を持ってきたら、おいしく仕上げてあげる。", "食べると少しのあいだ強くなれるのよ。火加減がコツね。"],
  },
  {
    id: "alchemist", name: "調合室の調合師 ミルラ", role: "alchemist", dx: 84, dz: 2 - PZ, wander: 0, priority: 0, yaw: NORTH,
    lines: ["ようこそ、王都の調合室へ。ハーブを持ってきたら、薬に仕上げてあげるわ。", "色をよく見て、ちょうどいい瞬間に止めるのがコツよ。腕が上がるほど、よく効く薬になるの。"],
  },
  {
    id: "priest", name: "転職所の神官 セラ", role: "priest", dx: 31, dz: 24 - PZ, wander: 0, priority: 0,
    lines: ["迷える旅人よ。いつか、別の道を選ぶ日が来るでしょう。", "剣を極めるも、魔の道を歩むも、あなたの自由です。"],
  },
  {
    id: "merchant", name: "市場の商人 ロッタ", role: "merchant", dx: -64, dz: 14 - PZ, wander: 0, priority: 0, yaw: SOUTH,
    lines: ["いらっしゃい！ポーションはいかが？", "魔物の落とし物や、採ってきた素材は、いい値で買い取るよ。"],
  },
  {
    // 王都の港（南の砂浜の桟橋）の船頭。守護神を倒すと、第2大陸への航路の話をする（言葉は guardian.ts の harborLines）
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
    id: "citizen3", name: "町の人 ヨハン", role: "citizen", dx: 4, dz: 60 - PZ, wander: 8, priority: 2,
    lines: ["北の門を出て街道を進めば、陽だまりの草原だ。", "最近、街道の近くでも魔物を見かけるらしい。気をつけなよ。"],
  },
  {
    id: "citizen4", name: "町の子ども ポコ", role: "citizen", dx: -22, dz: -10, wander: 20, priority: 3,
    lines: ["ぼくも大きくなったら、冒険者になるんだ！", "鬼ごっこしてるの。つかまえてみる？"],
  },
  {
    id: "citizen5", name: "町の人 マルタ", role: "citizen", dx: 44, dz: 6 - PZ, wander: 8, priority: 4,
    lines: ["調合室から、いい香りがしてくるでしょう？", "ハーブは、森の村のほうがよく採れるって聞いたわ。"],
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
