import type { InputState } from "./input";

/** スマホ確認用の仮の移動ボタン（M3 で正式なスティックに置き換える） */
export function setupTouchControls(input: InputState): void {
  // 指で操作する端末だけに出す
  if (!window.matchMedia("(pointer: coarse)").matches) return;

  const root = document.createElement("div");
  root.id = "touch-controls";
  root.innerHTML = `
    <div class="pad">
      <button data-f="1" data-r="0" class="up">▲</button>
      <button data-f="0" data-r="-1" class="left">◀</button>
      <button data-f="0" data-r="1" class="right">▶</button>
      <button data-f="-1" data-r="0" class="down">▼</button>
    </div>
    <button id="dodge-btn">回避</button>`;
  document.body.appendChild(root);

  // 押している指ごとに入力を覚える（斜め入力のため）
  const active = new Map<number, { f: number; r: number }>();
  const apply = (): void => {
    let f = 0;
    let r = 0;
    for (const v of active.values()) {
      f += v.f;
      r += v.r;
    }
    input.touchForward = f;
    input.touchRight = r;
  };

  root.querySelectorAll<HTMLButtonElement>(".pad button").forEach((btn) => {
    const v = { f: Number(btn.dataset.f), r: Number(btn.dataset.r) };
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      btn.setPointerCapture(e.pointerId);
      active.set(e.pointerId, v);
      apply();
    });
    const end = (e: PointerEvent): void => {
      active.delete(e.pointerId);
      apply();
    };
    btn.addEventListener("pointerup", end);
    btn.addEventListener("pointercancel", end);
  });

  root.querySelector("#dodge-btn")?.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    input.queueDodge();
  });
}
