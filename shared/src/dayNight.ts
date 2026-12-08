// 昼と夜：サーバーの時計（ミリ秒）だけから、どの端末でも同じ時刻を出す

/** 1日の長さ（現実のミリ秒）。昼32分＋夜16分 */
export const DAY_CYCLE_MS = 48 * 60_000;
/** 昼の長さ（1日の最初から） */
export const DAY_LENGTH_MS = 32 * 60_000;
/** 朝と夕方の、明るさが変わる時間（夕方は昼の終わり、朝は夜の終わり） */
export const DAY_TWILIGHT_MS = 2 * 60_000;

export type DayPhase = "day" | "dusk" | "night" | "dawn";

/** 1日の中の位置（0 〜 DAY_CYCLE_MS 未満。0 が昼のはじまり） */
export function dayClock(nowMs: number): number {
  return ((nowMs % DAY_CYCLE_MS) + DAY_CYCLE_MS) % DAY_CYCLE_MS;
}

/** 昼・夕方・夜・朝 */
export function dayPhase(nowMs: number): DayPhase {
  const t = dayClock(nowMs);
  if (t < DAY_LENGTH_MS - DAY_TWILIGHT_MS) return "day";
  if (t < DAY_LENGTH_MS) return "dusk";
  if (t < DAY_CYCLE_MS - DAY_TWILIGHT_MS) return "night";
  return "dawn";
}

/** 明るさ（1：昼 〜 0：夜）。朝と夕方は2分かけてなめらかに変わる */
export function daylight(nowMs: number): number {
  const t = dayClock(nowMs);
  const smooth = (v: number): number => v * v * (3 - 2 * v);
  if (t < DAY_LENGTH_MS - DAY_TWILIGHT_MS) return 1;
  if (t < DAY_LENGTH_MS) return smooth(1 - (t - (DAY_LENGTH_MS - DAY_TWILIGHT_MS)) / DAY_TWILIGHT_MS);
  if (t < DAY_CYCLE_MS - DAY_TWILIGHT_MS) return 0;
  return smooth((t - (DAY_CYCLE_MS - DAY_TWILIGHT_MS)) / DAY_TWILIGHT_MS);
}

/** 夜か（夜の敵が出る時間。明るさが半分より暗いとき） */
export function isNight(nowMs: number): boolean {
  return daylight(nowMs) < 0.5;
}
