// 草原の探索の新しい場所（H8）のうち、外の大陸にあるもの：崩れた見張り塔と古い石の環。
// （草原の小さな洞穴はダンジョン D5：plainsCave.ts）。位置・形の数値・石柱の順番の判定をここに置く。
// 場所の登録（見どころ・宝箱）は poi.ts、風の欠片は windShards.ts

import type { ChestLoot } from "./poi.js";
import { groundHeight } from "./terrain.js";

// ---- 崩れた見張り塔 ----

/** 塔の中心（m）。草原の東寄りの、ほぼ平らな丘の上 */
export const TOWER = { x: 186, z: -256 };
/** 塔の胴の半径（m）。この中には入れない */
export const TOWER_CORE_RADIUS = 3.6;
/** 外側の坂（塔のまわりをぐるっと登る道）の、塔の中心からの内側・外側の距離（m） */
export const TOWER_RAMP_INNER = 4.6;
export const TOWER_RAMP_OUTER = 7.6;
/** 坂の登り口の向き（ラジアン。南）と、そこから反時計回りに登る角度。1.5 周の4分の3回り */
export const TOWER_RAMP_START = -Math.PI / 2;
export const TOWER_RAMP_SWEEP = Math.PI * 1.5;
/** 頂上の高さ（足元の地面から、m） */
export const TOWER_HEIGHT = 10;
/** 頂上の足場の中心の、塔の中心からの距離と、広さ（半径、m）。坂の登り切った所（西側） */
export const TOWER_TOP_DIST = (TOWER_RAMP_INNER + TOWER_RAMP_OUTER) / 2;
export const TOWER_TOP_RADIUS = 2.4;

/** 坂が頂上の高さまで登り切る角度（足場の手前まで） */
const RISE_SWEEP = TOWER_RAMP_SWEEP - TOWER_TOP_RADIUS / TOWER_TOP_DIST;
const TOP_ANGLE = TOWER_RAMP_START + TOWER_RAMP_SWEEP;
/** 頂上の足場の中心 */
export const TOWER_TOP = { x: TOWER.x + Math.cos(TOP_ANGLE) * TOWER_TOP_DIST, z: TOWER.z + Math.sin(TOP_ANGLE) * TOWER_TOP_DIST };
/** 頂上の宝箱と風の欠片（足場の上に並べる） */
export const TOWER_CHEST = { x: TOWER_TOP.x, z: TOWER_TOP.z + 1.1 };
export const TOWER_SHARD = { x: TOWER_TOP.x, z: TOWER_TOP.z - 1.1 };
export const TOWER_CHEST_LOOT: ChestLoot = { gold: 260, items: [{ item: "potion", count: 3 }, { item: "iron_ore", count: 2 }] };

/** 塔の胴の中か（入れない） */
export function inTowerCore(x: number, z: number): boolean {
  return Math.hypot(x - TOWER.x, z - TOWER.z) < TOWER_CORE_RADIUS;
}

/** 坂の登り口から phi（ラジアン）進んだ所の、地面からの高さ（m）。足場の手前で頂上の高さになり、足場の角度のあいだは平ら（段差を作らない） */
export function towerRampRise(phi: number): number {
  return TOWER_HEIGHT * Math.max(0, Math.min(1, phi / RISE_SWEEP));
}

/** 坂か頂上の足場の、地面からの高さ（m）。足場の上でなければ 0 */
function towerRiseAt(x: number, z: number): number {
  const dx = x - TOWER.x;
  const dz = z - TOWER.z;
  if (Math.abs(dx) > TOWER_RAMP_OUTER + 3 || Math.abs(dz) > TOWER_RAMP_OUTER + 3) return 0;
  if (Math.hypot(x - TOWER_TOP.x, z - TOWER_TOP.z) <= TOWER_TOP_RADIUS) return TOWER_HEIGHT;
  const r = Math.hypot(dx, dz);
  if (r < TOWER_RAMP_INNER || r > TOWER_RAMP_OUTER) return 0;
  const turn = Math.PI * 2;
  const phi = (((Math.atan2(dz, dx) - TOWER_RAMP_START) % turn) + turn) % turn;
  return phi > TOWER_RAMP_SWEEP ? 0 : towerRampRise(phi);
}

/** 塔の足場の脇から登ったり飛び降りたりできないように、1歩で上り下りできる高さ（m） */
export const TOWER_MAX_STEP = 1;

/** 動く前と後の足場の高さの差が小さいか（坂を歩くのは通り、足場の横腹から入るのは通さない） */
export function towerStepOk(x: number, z: number, fromX: number, fromZ: number): boolean {
  return Math.abs(towerRiseAt(x, z) - towerRiseAt(fromX, fromZ)) <= TOWER_MAX_STEP;
}

/** 坂か頂上の足場の上なら、足元の高さ（m）。そうでなければ null（client が、立つ高さに使う） */
export function towerDeckHeight(data: Float32Array, x: number, z: number): number | null {
  const dx = x - TOWER.x;
  const dz = z - TOWER.z;
  if (Math.abs(dx) > TOWER_RAMP_OUTER + 3 || Math.abs(dz) > TOWER_RAMP_OUTER + 3) return null;
  const base = groundHeight(data, TOWER.x, TOWER.z);
  if (Math.hypot(x - TOWER_TOP.x, z - TOWER_TOP.z) <= TOWER_TOP_RADIUS) return base + TOWER_HEIGHT;
  const r = Math.hypot(dx, dz);
  if (r < TOWER_RAMP_INNER || r > TOWER_RAMP_OUTER) return null;
  const turn = Math.PI * 2;
  const phi = (((Math.atan2(dz, dx) - TOWER_RAMP_START) % turn) + turn) % turn;
  return phi > TOWER_RAMP_SWEEP ? null : base + towerRampRise(phi);
}

// ---- 古い石の環 ----

/** 環の中心と、石柱を置く半径（m） */
export const RING = { x: -68, z: -39, radius: 6 };

export interface RingPillar {
  /** 場所の名前（石碑の文に出てくる） */
  name: string;
  x: number;
  z: number;
}

/** 4本の石柱（北・東・南・西の順） */
export const RING_PILLARS: readonly RingPillar[] = [
  { name: "北星の柱", x: RING.x, z: RING.z + RING.radius },
  { name: "朝日の柱", x: RING.x + RING.radius, z: RING.z },
  { name: "大地の柱", x: RING.x, z: RING.z - RING.radius },
  { name: "夕日の柱", x: RING.x - RING.radius, z: RING.z },
];

/** 触れる順番（RING_PILLARS の番号）：朝日 → 北星 → 夕日 → 大地 */
export const RING_ORDER: readonly number[] = [1, 0, 3, 2];

/** 近くの石碑（読むと文が出る）の場所と文。文は RING_ORDER と同じ順に柱の名前を並べる */
export const RING_TABLET = { x: RING.x + 6.4, z: RING.z - 6.4 };
export const RING_TABLET_TEXT = `古い石碑：「${RING_ORDER.map((i) => RING_PILLARS[i]!.name).join("に触れ、")}に触れよ。順を違えれば、柱は眠りにつく。」`;

/** 順番の途中で、このあいだ（秒）柱に触れなかったら、最初からになる */
export const RING_SEQ_TIMEOUT_SEC = 120;

/** 石柱に触れた結果：続けて触れる（count 本目まで正しい）・間違えた（最初から）・全部正しく触れた */
export type RingTouchResult = { state: "progress"; count: number } | { state: "wrong" } | { state: "solved" };

/** 石柱 pillar に触れる。seq はここまでに正しく触れた番号。新しい seq と結果を返す（間違えたら seq は空に戻る） */
export function ringTouch(seq: readonly number[], pillar: number): { seq: number[]; result: RingTouchResult } {
  if (RING_ORDER[seq.length] !== pillar) return { seq: [], result: { state: "wrong" } };
  const next = [...seq, pillar];
  if (next.length === RING_ORDER.length) return { seq: [], result: { state: "solved" } };
  return { seq: next, result: { state: "progress", count: next.length } };
}

/** 地下の小部屋の宝箱の場所（環の真ん中）と、地面からの深さ（m。見た目だけ）と中身 */
export const RING_VAULT_DEPTH = 3.2;
export const RING_VAULT_LOOT: ChestLoot = { gold: 300, items: [{ item: "glow_moss", count: 3 }, { item: "potion", count: 2 }] };
