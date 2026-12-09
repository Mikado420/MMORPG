// 守護神の聖域（D3）：古樹の西の窪地と、そこへ入る道をふさぐ結界。座標は m（x：東、z：北）。
// 地形図スクリプト（tools/map-01-terrain.py）の「守護神の聖域」の窪地（マス 115, 115）と、
// 谷間の壁の切り通し（マス 250, 112）と同じ場所。結界の判定は server が決める（client は同じ式で先に止まるだけ）

import { DUNGEON_BOSS_NAMES, MIDBOSS_DUNGEONS, type BossDungeonId, type DungeonId } from "./dungeons.js";
import type { WalkableFn } from "./movement.js";
import { colToWorld, rowToWorld, worldToCol, worldToRow } from "./terrain.js";

/** 0〜1 をなめらかにつなぐ（a > b なら、v が大きいほど 0 に近づく） */
function smoothstep(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** 聖域の中心（窪地の真ん中。祭壇がある） */
export const SANCTUARY_CENTER = { x: colToWorld(115), z: rowToWorld(115) } as const;

/** 聖域らしさが 1 になる半径（マス）と、0 になる半径（マス）。その間（約100m）が「移り変わりの帯」 */
export const SANCTUARY_NEAR_CELLS = 55;
export const SANCTUARY_FAR_CELLS = 105;

/**
 * 守護神の聖域らしさ（0：ほかの区間 〜 1：聖域の中）。青緑の色合い・光の粒・空と霧を混ぜるのに使う。
 * height はその場所の地面の高さ（m）。結界のすぐ向こう側から、だんだん濃くなる
 */
export function sanctuaryWeight(x: number, z: number, height: number): number {
  const d = Math.hypot(worldToCol(x) - 115, worldToRow(z) - 115);
  return smoothstep(SANCTUARY_FAR_CELLS, SANCTUARY_NEAR_CELLS, d) * smoothstep(0, 4, height);
}

// ---- 結界 ----

/** 結界の中心（古樹と聖域の間の、谷間の壁の切り通し）と、ふさぐ円の半径（m。切り通しの幅より広く取る） */
export const BARRIER = { x: colToWorld(250), z: rowToWorld(112), radius: 24 } as const;
/** 結界のそば（縁からこの距離 m 以内）に来たら、通れるかどうかを知らせる */
export const BARRIER_NOTICE_M = 12;
/** 通れない人を押し戻すとき、結界の縁から外へ出す距離（m） */
const BARRIER_PUSH_M = 1.5;

/** 結界の円の中か（通れる人かどうかは見ない） */
export function inBarrier(x: number, z: number): boolean {
  return Math.hypot(x - BARRIER.x, z - BARRIER.z) < BARRIER.radius;
}

/** 結界を通るのに足りない中ボス（ゴブリンロード・番人・マッシドキングのうち、倒した記録がないもの） */
export function missingBarrierBosses(bosses: readonly DungeonId[]): BossDungeonId[] {
  return MIDBOSS_DUNGEONS.filter((d) => !bosses.includes(d));
}

/** 結界を通れるか（中ボス3体を倒した記録がある） */
export function barrierOpen(bosses: readonly DungeonId[]): boolean {
  return missingBarrierBosses(bosses).length === 0;
}

/** 足りない中ボスの名前（「ゴブリンロード・マッシドキング」のように） */
export function missingBossNames(bosses: readonly DungeonId[]): string {
  return missingBarrierBosses(bosses)
    .map((d) => DUNGEON_BOSS_NAMES[d])
    .join("・");
}

/** 結界のそばに来たときの知らせの文（通れる人・通れない人で違う） */
export function barrierText(bosses: readonly DungeonId[]): string {
  if (barrierOpen(bosses)) return "結界が道を開けた。聖域へ進める";
  return `結界に阻まれた。まだ通れない（足りない中ボス：${missingBossNames(bosses)}）`;
}

/** その人の入れない場所の判定：ふつうの判定に、記録がなければ結界の円の中を足す */
export function withBarrier(base: WalkableFn, bosses: readonly DungeonId[]): WalkableFn {
  if (barrierOpen(bosses)) return base;
  return (x, z, fx, fz) => base(x, z, fx, fz) && !inBarrier(x, z);
}

/**
 * 結界の円の中にいる通れない人を、東（古樹のほう）の外へ出す場所。円の中にいなければ null。
 * ワープや瞬間移動で入り込んだときの保険（通常は歩いて入れない）
 */
export function barrierPushOut(x: number, z: number, bosses: readonly DungeonId[]): { x: number; z: number } | null {
  if (barrierOpen(bosses) || !inBarrier(x, z)) return null;
  return { x: BARRIER.x + BARRIER.radius + BARRIER_PUSH_M, z: BARRIER.z };
}
