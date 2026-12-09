// 不具合を調べるための表示（URL に ?debug=1 を付けたときだけ出す）。
// 画面に触れたとき、指の下にあった要素（何に押されたか）と、起きたエラーを画面の上に小さく出す。
// スマホだけで開発しているので、押せなくなったときにスクリーンショットで原因を見られるようにする。

const MAX_LINES = 6;

function describe(el: Element | null): string {
  if (!el) return "なし";
  const h = el as HTMLElement;
  if (h.id) return `#${h.id}`;
  const cls = typeof h.className === "string" && h.className ? `.${h.className.trim().split(/\s+/).join(".")}` : "";
  return `${el.tagName.toLowerCase()}${cls}`;
}

export function setupDebugTouch(): void {
  if (!new URLSearchParams(location.search).has("debug")) return;
  const box = document.createElement("div");
  box.style.cssText =
    "position:fixed;left:50%;top:4px;transform:translateX(-50%);z-index:99999;max-width:70vw;" +
    "padding:3px 8px;background:rgba(0,0,0,.75);color:#7f7;font:11px/1.35 monospace;" +
    "pointer-events:none;white-space:pre-wrap;border-radius:4px";
  document.body.appendChild(box);
  const lines: string[] = [];
  const active = new Set<number>();
  let lastError = "";
  const show = (): void => {
    box.textContent = `指:${active.size}  ${lastError ? "エラー:" + lastError : ""}\n` + lines.join("\n");
  };
  const push = (s: string): void => {
    lines.unshift(s);
    if (lines.length > MAX_LINES) lines.length = MAX_LINES;
    show();
  };
  window.addEventListener(
    "pointerdown",
    (e) => {
      active.add(e.pointerId);
      const top = document.elementFromPoint(e.clientX, e.clientY);
      push(`押:${describe(e.target as Element)} 上:${describe(top)} id${e.pointerId}`);
    },
    true,
  );
  const up = (e: PointerEvent): void => {
    active.delete(e.pointerId);
    show();
  };
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", up, true);
  window.addEventListener("error", (e) => {
    lastError = String(e.message).slice(0, 80);
    show();
  });
  window.addEventListener("unhandledrejection", (e) => {
    lastError = String(e.reason).slice(0, 80);
    show();
  });
  show();
}
