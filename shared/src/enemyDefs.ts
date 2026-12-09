// 敵の種類ごとの決まり（強さ・動き・攻撃・経験値・落とすアイテム）。数値はまだ仮。あとで調整する。
// 敵の出現・動き・攻撃・ダメージ・ドロップを決めるのは server。client は見た目にだけ使う

import { SCARECROW_DEFENSE, SCARECROW_MAX_HP, SCARECROW_RADIUS, SCARECROW_RESET_SEC } from "./constants.js";
import type { CombatStats, Element } from "./combat.js";
import type { ItemId } from "./items.js";
import type { RecipeId } from "./craft.js";
import { HILL_ENEMY_DEFS, type HillEnemyKind } from "./hillEnemies.js";
import { CAVE_ENEMY_DEFS, type CaveEnemyKind } from "./caveEnemies.js";
import { LAKE_ENEMY_DEFS, type LakeEnemyKind } from "./lakeEnemies.js";
import { RUIN_ENEMY_DEFS, type RuinEnemyKind } from "./ruinEnemies.js";
import { FOREST_ENEMY_DEFS, type ForestEnemyKind } from "./forestEnemies.js";
import { ROOT_ENEMY_DEFS, type RootEnemyKind } from "./rootEnemies.js";
import { GORGE_ENEMY_DEFS, type GorgeEnemyKind } from "./gorgeEnemies.js";
import { SANCTUARY_ENEMY_DEFS, type SanctuaryEnemyKind } from "./sanctuaryEnemies.js";
import { GUARDIAN_ENEMY_DEFS, type GuardianEnemyKind } from "./guardianEnemies.js";
import { NIGHT_ENEMY_DEFS, type NightEnemyKind } from "./nightEnemies.js";

/**
 * 敵の種類（風車の丘の敵は hillEnemies.ts、ゴブリンの洞窟の敵は caveEnemies.ts、鏡の湖の敵は lakeEnemies.ts、
 * 湖底の遺跡の敵は ruinEnemies.ts、古樹の森の敵は forestEnemies.ts、古樹の根の迷宮の敵は rootEnemies.ts、霧の渓谷の敵は gorgeEnemies.ts、守護神の聖域の敵は sanctuaryEnemies.ts、大樹の守護神は guardianEnemies.ts）
 */
export type EnemyKind =
  | "scarecrow"
  | "slime"
  | "rabbit"
  | HillEnemyKind
  | CaveEnemyKind
  | LakeEnemyKind
  | RuinEnemyKind
  | ForestEnemyKind
  | RootEnemyKind
  | GorgeEnemyKind
  | SanctuaryEnemyKind
  | GuardianEnemyKind
  | NightEnemyKind;

/**
 * 敵の今の動き（見た目に使う）
 * - idle：止まっている　- move：歩いている・追いかけている
 * - windup：攻撃の構え　- dash：体当たり・突進の最中　- recover：攻撃のあとのすき
 */
export type EnemyAct = "idle" | "move" | "windup" | "dash" | "recover";

/** 倒したときに落とすアイテム1種類ぶん */
export interface DropRule {
  item: ItemId;
  /** 落とす確率（0〜1） */
  chance: number;
  /** 落とす個数（min〜max のどれか） */
  min: number;
  max: number;
}

/** 敵の種類ごとの決まり */
export interface EnemyDef {
  name: string;
  /** 体の半径（m。当たり判定に使う） */
  radius: number;
  element: Element;
  /** Lv1 の強さと、レベルが1上がるごとに増える量 */
  hp: number;
  hpPerLevel: number;
  attack: number;
  attackPerLevel: number;
  defense: number;
  defensePerLevel: number;
  /** うろつくときと、追いかけるときの速さ（m/秒） */
  walkSpeed: number;
  chaseSpeed: number;
  /** 出現位置からうろつく範囲の半径（m） */
  wanderRadius: number;
  /** この距離（m）にプレイヤーが来たら追いかけ始める。0 なら追いかけない */
  aggroRange: number;
  /** 出現位置からこの距離（m）より離れたら、追うのをやめて戻る */
  leashRange: number;
  /** 群れで動く（1体が狙われたり気づいたりすると、同じ群れの仲間も一緒に来る） */
  pack: boolean;
  /** プレイヤーの体の表面からこの距離（m）まで近づいたら、攻撃の構えに入る */
  attackRange: number;
  /** 構えの時間（秒）。構えの最後に向きを決めて飛び出す */
  windupSec: number;
  /** 体当たり・突進で進む距離（m）と、かける時間（秒） */
  dashDistance: number;
  dashSec: number;
  /** 攻撃のあとのすき（秒） */
  recoverSec: number;
  /** 体当たり・突進の攻撃力の倍率 */
  power: number;
  /** 倒されてから同じ場所に戻ってくるまでの時間（秒） */
  respawnSec: number;
  /** 倒したときの経験値（Lv1 の値と、レベルが1上がるごとに増える量） */
  exp: number;
  expPerLevel: number;
  drops: DropRule[];
  /** 倒すと、ダメージを与えた人が覚えるレシピ書（ownJob なら books のうち自分の職業で使える最初の1つ。まだ覚えていないものだけ） */
  recipeDrops?: readonly { books: readonly RecipeId[]; chance: number; ownJob?: boolean }[];
  /**
   * 群れで囲む（ハウンド）：追うとき、相手のまわりの自分の持ち場（出現位置ごとの角度）へ回り込む。
   * 1回の計算で回り込む角度の上限（ラジアン）。なければ、まっすぐ近づく
   */
  surround?: number;
  /**
   * 広い範囲の突進（キングボア）：突進が、通り道のこの幅（m。体の半径に足す）にいる全員に当たり、当たっても止まらない。
   * なければ、最初に触れた1人に当たって止まる
   */
  sweep?: number;
  /** フィールドボス（頭の上の名前を目立たせる。見た目だけ） */
  boss?: boolean;
  /**
   * 飛び道具（弓兵の矢・呪術師の闇の弾）：体当たりのかわりに、構えの最後の向きへ弾を飛ばす。
   * 弾は dashDistance（m）を dashSec（秒）で飛び、通り道の最初の1人に当たる。width は弾の太さ（m。体の半径に足す）。
   * 弾が飛んでいるあいだ（dash）、撃った敵は動かない。
   * pull があれば（レイクトードの舌）、当たった人を、撃った敵の体の表面から pull（m）の所まで引き寄せる
   */
  shot?: { width: number; pull?: number };
  /**
   * 泳ぐ（アギト）：湖の水の中と、水から少しの岸を動ける。水の中で止まっている・動いているあいだは
   * 潜っていて、攻撃が当たらない（isSubmerged）
   */
  swims?: boolean;
  /** 相手がこの距離（m）より近いと、後ろへ下がって間をとる（弓兵・呪術師） */
  keepAway?: number;
  /**
   * 味方を回復する（呪術師）：range（m）以内で、HP が below（割合）より減っている仲間がいれば、
   * 構えてから最大 HP の ratio だけ回復する。一度回復したら cooldownSec（秒）は回復しない
   */
  heal?: { ratio: number; below: number; range: number; cooldownSec: number };
  /** 手下を呼ぶ（ゴブリンロード）：戦っているあいだ everySec（秒）ごとに kind を count 体呼ぶ。呼んだ手下が生きているのは max 体まで */
  summon?: { kind: EnemyKind; level: number; count: number; everySec: number; max: number };
  /** 激昂（ゴブリンロード）：HP が hpRatio（割合）以下になると、動きが速く、攻撃が強くなる（倍率）。そのとき手下も呼ぶ */
  enrage?: { hpRatio: number; speedMult: number; windupMult: number; powerMult: number };
  /**
   * 光線の薙ぎ払い（遺跡の番人）：体当たりのかわりに、構えの最後の向きを中心に、arcDeg（度）の扇を
   * 右から左へ dashSec（秒）かけて光線でなぎ払う。光線は体の表面から range（m）まで届き、通った所にいた全員に1回ずつ当たる。
   * 構えのあいだは向きを変えない（構えを見て、横や後ろへ回れば当たらない）
   */
  beam?: { range: number; arcDeg: number };
  /**
   * 背中の弱点（遺跡の番人）：攻撃のあとのすき（recover）のあいだだけ背中に弱点が出て、
   * 背中側 arcDeg（度）の扇の中から当てた攻撃のダメージが mult 倍になる
   */
  weakPoint?: { mult: number; arcDeg: number };
  /**
   * 床の仕掛け（遺跡の番人）：戦っているあいだ everySec（秒）ごとに、狙える人の足元と、まわりに count か所の
   * 床の仕掛けを起動する。delaySec（秒）後に、半径 radius（m）の中にいる人に、攻撃力の power 倍で当たる（0 なら当たらない）。
   * spores があれば（マッシドキングの胞子撒き）、作動した場所に、同じ半径のポイズンスポアの雲が spores（秒）残る
   */
  traps?: { everySec: number; count: number; radius: number; delaySec: number; power: number; spores?: number };
  /**
   * 範囲の叩きつけ（トレント）：体当たりのかわりに、構えの最後に、前方 reach（m。体の表面から）の所を中心にした
   * 半径 radius（m）の円の中にいる全員に当たる。構えのあいだは向きを変えない（離れれば当たらない）。
   * 叩きつけたあと dashSec（秒）は腕を下ろしたまま動かない
   */
  slam?: { radius: number; reach: number };
  /** ポイズンスポア（マッシド）：倒れると、その場に半径 radius（m）の胞子の雲が sec（秒）残り、中にいる人が毒になる */
  spores?: { radius: number; sec: number };
  /** 空を飛ぶ（ミストフライ・ミストフェアリー・ミストドラゴン）：見た目だけ。hover（m）の高さに浮かび、構え・突進のときに上下する */
  flies?: { hover: number };
  /**
   * 岩に化けて待ち伏せ（岩トカゲ）：動かず岩の姿でいて、プレイヤーが revealRange（m）に近づくか、攻撃を受けると正体を現して襲う。
   * 追うのをやめて出現位置に戻ると、また岩に化ける
   */
  ambush?: { revealRange: number };
  /**
   * 冷たい霧を吹きかけて動きを遅くする（ミストフェアリー）：体当たりのかわりに、構えの最後に、range（m）以内の全員に power 倍の小ダメージを与え、
   * slowSec（秒）のあいだ歩く速さを SLOW_SPEED_MULT 倍にする（movement.ts）。吹きかけたあと dashSec（秒）は動かない
   */
  screech?: { range: number; slowSec: number };
  /**
   * 魔法を跳ね返す（水晶スライム）：魔法の攻撃（魔道士の魔力弾・火球）は、敵にダメージを与えず、
   * 撃った人に本来のダメージの ratio 倍が返る。物理の攻撃のダメージは physical 倍になる（物理に弱い）
   */
  reflect?: { ratio: number; physical: number };
  /** 霧を広げて視界を悪くする（ミストドラゴン）：生きているあいだ、半径 radius（m）以内にいる人の画面の霧が濃くなる（見た目だけ） */
  mist?: { radius: number };
  /**
   * 尾の薙ぎ払い（ミストドラゴン）：体のふち（半径）から range（m）以内に人がいると、windupSec（秒）構えて、
   * そのまわりの全員に power 倍のダメージを与え、体から遠ざかる向きへ knockback（m）はじく。そのあと dashSec（秒）は動かない
   */
  tail?: { range: number; windupSec: number; knockback: number; power: number };
  /** 構えのあいだ向きを変えない（大樹の守護神の突進。構えを見て横へ避ければ当たらない） */
  lockAim?: boolean;
  /** 苔で少しずつ回復する（森の番人）：生きているあいだ、1秒に最大 HP の ratioPerSec（割合）ずつ回復する */
  regen?: { ratioPerSec: number };
  /** 夜だけ出る（夜の敵）：朝になると消える。戦っている途中の敵は、倒されるか離れるまで残る */
  nightOnly?: boolean;
  /** 物理ダメージを減らす（難破船の亡霊）：魔法と、属性のある攻撃（光など）以外のダメージが mult 倍になる */
  physicalMult?: number;
  /** 姿を消す（インプ）：近づくとき・うろつくときは姿が見えず、単体の攻撃が当たらない。範囲攻撃に当たると revealSec（秒）姿が見える */
  cloak?: { revealSec: number };
  /** 素材を盗んで逃げる（インプ）：当たると持ち物の素材を1個盗み、fleeSec（秒）逃げる。逃げ切られたら失う。倒せば取り返せる */
  steal?: { fleeSec: number; fleeSpeed: number };
  /** 一度だけ起き上がる（骸骨兵）：倒されて sec（秒）後に、最大 HP の hpRatio（割合）で起き上がる。光属性でとどめを刺すと起き上がらない */
  rise?: { sec: number; hpRatio: number };
}

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  // 訓練用のかかし（動かず、攻撃せず、経験値もアイテムもない）
  scarecrow: {
    name: "訓練用のかかし",
    radius: SCARECROW_RADIUS,
    element: "none",
    hp: SCARECROW_MAX_HP,
    hpPerLevel: 0,
    attack: 0,
    attackPerLevel: 0,
    defense: SCARECROW_DEFENSE,
    defensePerLevel: 0,
    walkSpeed: 0,
    chaseSpeed: 0,
    wanderRadius: 0,
    aggroRange: 0,
    leashRange: 0,
    pack: false,
    attackRange: 0,
    windupSec: 0,
    dashDistance: 0,
    dashSec: 0,
    recoverSec: 0,
    power: 0,
    respawnSec: SCARECROW_RESET_SEC,
    exp: 0,
    expPerLevel: 0,
    drops: [],
  },
  // 草原スライム：群れでゆっくり近づき、体当たりする
  slime: {
    name: "草原スライム",
    radius: 0.55,
    element: "wind",
    hp: 40,
    hpPerLevel: 10,
    attack: 8,
    attackPerLevel: 2,
    defense: 2,
    defensePerLevel: 1,
    walkSpeed: 1.2,
    chaseSpeed: 2.4,
    wanderRadius: 5,
    aggroRange: 8,
    leashRange: 20,
    pack: true,
    attackRange: 0.9,
    windupSec: 0.6,
    dashDistance: 1.6,
    dashSec: 0.3,
    recoverSec: 0.9,
    power: 1,
    respawnSec: 20,
    exp: 3,
    expPerLevel: 1,
    drops: [{ item: "slime_jelly", chance: 0.8, min: 1, max: 2 }],
  },
  // アルミラ：素早く動き、少し離れた所から構えて、まっすぐ突進する
  rabbit: {
    name: "アルミラ",
    radius: 0.45,
    element: "wind",
    hp: 55,
    hpPerLevel: 12,
    attack: 10,
    attackPerLevel: 3,
    defense: 3,
    defensePerLevel: 1,
    walkSpeed: 2.5,
    chaseSpeed: 6.5,
    wanderRadius: 8,
    aggroRange: 12,
    leashRange: 25,
    pack: false,
    attackRange: 4.5,
    windupSec: 0.5,
    dashDistance: 6,
    dashSec: 0.3,
    recoverSec: 1.2,
    power: 1.3,
    respawnSec: 25,
    exp: 5,
    expPerLevel: 2,
    drops: [
      { item: "rabbit_fur", chance: 0.6, min: 1, max: 1 },
      { item: "beast_meat", chance: 0.5, min: 1, max: 1 },
    ],
  },
  ...HILL_ENEMY_DEFS,
  ...CAVE_ENEMY_DEFS,
  ...LAKE_ENEMY_DEFS,
  ...RUIN_ENEMY_DEFS,
  ...FOREST_ENEMY_DEFS,
  ...ROOT_ENEMY_DEFS,
  ...GORGE_ENEMY_DEFS,
  ...SANCTUARY_ENEMY_DEFS,
  ...GUARDIAN_ENEMY_DEFS,
  ...NIGHT_ENEMY_DEFS,
};

/** 体当たり・突進が当たる距離の余裕（m。敵とプレイヤーの体の半径の和に足す） */
export const ENEMY_HIT_REACH = 0.3;

/** 追いかけている相手が aggroRange のこの倍より遠くへ離れたら、あきらめて戻る */
export const ENEMY_GIVE_UP_MULT = 2;

/** 囲む敵（surround）は、持ち場の向きとの差がこの角度（ラジアン）以内になってから構える */
export const ENEMY_SURROUND_ATTACK_RAD = 0.4;

/** 戻るときの速さ（追いかける速さの倍率） */
export const ENEMY_RETURN_SPEED_MULT = 1.2;

/** うろついたあと、次に動き出すまでに止まっている時間（秒。min〜max のどれか） */
export const ENEMY_IDLE_MIN_SEC = 2;
export const ENEMY_IDLE_MAX_SEC = 5;

/** 全部の敵の HP にかける倍率（L3：スキルが強くなったぶん、敵が早く倒れすぎないようにする。どの敵も同じ割合。訓練用のかかしだけは変えない） */
export const ENEMY_HP_MULT = 1.5;

/** その種類・レベルの敵の強さ */
export function enemyStats(kind: EnemyKind, level: number): CombatStats {
  const d = ENEMY_DEFS[kind];
  const up = Math.max(0, level - 1);
  return {
    maxHp: Math.round((d.hp + d.hpPerLevel * up) * (kind === "scarecrow" ? 1 : ENEMY_HP_MULT)),
    attack: d.attack + d.attackPerLevel * up,
    defense: d.defense + d.defensePerLevel * up,
    element: d.element,
  };
}

/** その種類・レベルの敵を倒したときの経験値 */
export function enemyExp(kind: EnemyKind, level: number): number {
  const d = ENEMY_DEFS[kind];
  return d.exp + d.expPerLevel * Math.max(0, level - 1);
}

/** 戻るときに、この時間（秒）が過ぎても出現位置に着かなければ、出現位置に移す（地形に引っかかったとき用） */
export const ENEMY_RETURN_TIMEOUT_SEC = 15;
