/** 画質（低・中・高）。重い処理の量をこれで切り替える */
export type GraphicsLevel = "low" | "mid" | "high";

/**
 * 今の画質。URL に ?quality=low|mid|high を付けると選べる。
 * 指定がなければ、スマホ（タッチ操作）は中、PC は高
 */
export function graphicsLevel(): GraphicsLevel {
  const v = new URLSearchParams(window.location.search).get("quality");
  if (v === "low" || v === "mid" || v === "high") return v;
  return window.matchMedia("(pointer: coarse)").matches ? "mid" : "high";
}
