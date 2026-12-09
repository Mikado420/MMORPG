// 敵1体ぶんの情報と、敵の動きの計算に使うものの形。server だけで使う

import type { CombatStats, CombatTarget, EnemyDef, EnemyKind, ItemId, WalkableFn } from "@mmorpg/shared";

/**
 * 敵の考えている状態
 * - idle：止まっている　- wander：出現位置のまわりをうろつく　- chase：プレイヤーを追う
 * - windup：攻撃の構え　- dash：体当たり・突進　- recover：攻撃のあとのすき　- return：出現位置へ戻る
 * - flee：盗んだ素材を持って逃げる（いたずら妖精）
 */
export type AiState = "idle" | "wander" | "chase" | "windup" | "dash" | "recover" | "return" | "flee";

/** server だけが持つ敵1体ぶんの情報 */
export interface EnemySim extends CombatTarget {
  id: string;
  kind: EnemyKind;
  /** 今の動きの決まり（激昂すると、速く強い決まりに入れ替わる） */
  def: EnemyDef;
  /** 元の決まり */
  baseDef: EnemyDef;
  level: number;
  /** 群れの番号 */
  camp: number;
  /** 群れの中の持ち場の角度（ラジアン。囲む敵が回り込む向き） */
  slot: number;
  homeX: number;
  homeZ: number;
  homeFacing: number;
  facing: number;
  stats: CombatStats;
  hp: number;
  state: AiState;
  /** 今の状態の残り時間（秒） */
  timer: number;
  /** 追っているプレイヤーの id */
  targetId: string | null;
  /** うろつく先 */
  goalX: number;
  goalZ: number;
  /** 体当たり・突進の向きと、残りの距離（m）。当たったら止まる */
  dashDirX: number;
  dashDirZ: number;
  dashLeft: number;
  /** 広い突進（sweep）で、今の突進のあいだにもう当てたプレイヤー（1回の突進で同じ人に2度当てない） */
  dashHit: Set<string>;
  /** 飛んでいる弾（矢・闇の弾）の位置。弾の向きと残りの距離は dashDirX・dashDirZ・dashLeft */
  shotX: number;
  shotZ: number;
  /** 舌で引き寄せている人の id（湖ガエル。すきのあいだ引っぱる） */
  pullId: string | null;
  /** 回復の構えのとき、回復する仲間の id */
  healTargetId: string | null;
  /** 回復・手下を呼ぶまでの残り時間（秒） */
  skillTimer: number;
  /** 苔で回復するぶんのたまり（HP は整数なので、1以上たまったぶんだけ足す） */
  regenAcc: number;
  /** 構えているのが尾の薙ぎ払いか（ミストドラゴン。false なら、ふつうの急降下の構え） */
  tailing: boolean;
  /** 岩に化けて待ち伏せしているか（岩トカゲ。正体を現すまで動かない） */
  hidden: boolean;
  /** 激昂しているか */
  enraged: boolean;
  /** 族長に呼ばれた手下か（倒されると消え、戻ってこない） */
  summoned: boolean;
  /** HP が 0 になってから戻ってくるまでの残り時間（秒）。生きている間は 0 */
  respawnLeft: number;
  /** 夜の敵が今いないか（昼のあいだ・出る前。いない敵は見えず、攻撃も当たらない） */
  gone: boolean;
  /** 一度起き上がったか（骸骨兵） */
  risen: boolean;
  /** 倒れてから起き上がるまでの残り時間（秒。起き上がらないなら 0） */
  riseLeft: number;
  /** 盗んで持っている素材と、盗まれた人の id（いたずら妖精。逃げ切ったら失う・倒したら持ち主に返る） */
  carry: { item: ItemId; victimId: string } | null;
  /** 範囲攻撃に当たって、姿が見えている残り時間（秒。いたずら妖精） */
  revealLeft: number;
  /** 罠で動けない残り時間（秒） */
  rootLeft: number;
  /** 水槍で遅くなっている残り時間（秒）と、動きの速さの倍率 */
  slowLeft: number;
  slowMult: number;
  /** 不協和音：攻撃力と防御力が下がっている残り時間（秒）と、下がる割合 */
  discordLeft: number;
  discordDown: number;
  /** 毒刃の毒：残り時間（秒）・次に削るまでの時間（秒）・威力の倍率・毒にした人の id */
  poisonLeft: number;
  poisonTimer: number;
  poisonScale: number;
  poisonOwner: string | null;
  /** 姿を消しているか（いたずら妖精。単体の攻撃が当たらない） */
  cloaked: boolean;
  /** 今の命のあいだにダメージを与えたプレイヤー（倒したときに経験値を配る） */
  attackers: Set<string>;
}

/** 敵が狙える相手（プレイヤー） */
export interface AiPlayer {
  id: string;
  x: number;
  z: number;
  hp: number;
}

/** 敵の動きの計算に必要なもの */
export interface AiContext {
  players: readonly AiPlayer[];
  walkable: WalkableFn;
  rng: () => number;
  /** 体当たり・突進がプレイヤーに当たった（power は攻撃力の倍率。なければ敵の決まりの値） */
  hitPlayer: (enemy: EnemySim, player: AiPlayer, power?: number) => void;
  /** 群れの仲間に、同じ相手を狙わせる */
  alertPack: (enemy: EnemySim, playerId: string) => void;
  /** 部屋の敵すべて（回復する仲間を探すのに使う） */
  allies: readonly EnemySim[];
  /** 仲間を回復した */
  healed: (enemy: EnemySim, target: EnemySim, amount: number) => void;
  /** 手下を呼ぶ */
  summon: (enemy: EnemySim) => void;
  /** プレイヤーを (x, z) へ動かす（引き寄せ）。入れない場所なら動かさず false */
  movePlayer: (playerId: string, x: number, z: number) => boolean;
  /** プレイヤーの動きを sec 秒のあいだ遅くする（ミストフェアリーの冷たい霧） */
  slowPlayer: (playerId: string, sec: number) => void;
}
