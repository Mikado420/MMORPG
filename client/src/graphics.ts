/** 画質（低・中・高）。重い処理の量をこれで切り替える */
export type GraphicsLevel = "low" | "mid" | "high";

const QUALITY_KEY = "mmorpg.quality";

/**
 * 今の画質。URL に ?quality=low|mid|high を付けると選べる。
 * 指定がなければ、メニューの設定で選んで端末に保存したもの。それもなければ、スマホ（タッチ操作）は中、PC は高
 */
export function graphicsLevel(): GraphicsLevel {
  const v = new URLSearchParams(window.location.search).get("quality");
  if (v === "low" || v === "mid" || v === "high") return v;
  try {
    const saved = localStorage.getItem(QUALITY_KEY);
    if (saved === "low" || saved === "mid" || saved === "high") return saved;
  } catch {
    // 使えないときは、端末に合わせた初めの値
  }
  return window.matchMedia("(pointer: coarse)").matches ? "mid" : "high";
}

/** 画質を端末に保存する（URL の指定があるときは URL が先。読み込み直すと反映される） */
export function setGraphicsLevel(level: GraphicsLevel): void {
  try {
    localStorage.setItem(QUALITY_KEY, level);
  } catch {
    // 保存できなくても、URL の指定で選べる
  }
  const url = new URL(window.location.href);
  if (url.searchParams.has("quality")) {
    url.searchParams.set("quality", level);
    window.history.replaceState(null, "", url);
  }
}
