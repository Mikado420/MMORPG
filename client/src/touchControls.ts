import type { InputState } from "./input";
import { TOUCH } from "./sceneConfig";

/** スマホ用の操作（左下スティック・右側スワイプ・攻撃ボタン・回避ボタン・縦画面の案内）。PCでは何も出さない */
export function setupTouchControls(input: InputState): void {
  if (!window.matchMedia("(pointer: coarse)").matches) return;

  const root = document.createElement("div");
  root.id = "touch-controls";
  root.innerHTML = `
    <div id="swipe-zone"></div>
    <div id="stick"><div id="stick-knob"></div></div>
    <button id="attack-btn">攻撃</button>
    <button id="dodge-btn">回避</button>
    <div id="rotate-hint"><div>端末を横にしてください</div></div>`;
  document.body.appendChild(root);

  const stick = root.querySelector<HTMLElement>("#stick")!;
  const knob = root.querySelector<HTMLElement>("#stick-knob")!;
  const zone = root.querySelector<HTMLElement>("#swipe-zone")!;
  const dodge = root.querySelector<HTMLElement>("#dodge-btn")!;
  const attack = root.querySelector<HTMLElement>("#attack-btn")!;

  // スティック：外円の中心からの傾きで移動方向と速さを決める
  let stickId: number | null = null;
  const moveStick = (e: PointerEvent): void => {
    const rect = stick.getBoundingClientRect();
    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > TOUCH.stickRadius) {
      dx = (dx / len) * TOUCH.stickRadius;
      dy = (dy / len) * TOUCH.stickRadius;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / TOUCH.stickRadius;
    const ny = dy / TOUCH.stickRadius;
    const mag = Math.hypot(nx, ny);
    if (mag < TOUCH.deadZone) {
      input.touchForward = 0;
      input.touchRight = 0;
    } else {
      input.touchRight = nx;
      input.touchForward = -ny; // 画面の上 = 前
    }
  };
  const resetStick = (): void => {
    stickId = null;
    knob.style.transform = "";
    input.touchForward = 0;
    input.touchRight = 0;
  };
  const endStick = (e: PointerEvent): void => {
    if (e.pointerId === stickId) resetStick();
  };
  stick.addEventListener("pointerdown", (e) => {
    // 前の指の「離した」が届かずに残っていても、新しく触れた指で取り直す（走ったまま戻らないのを防ぐ）
    e.preventDefault();
    stickId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    moveStick(e);
  });
  stick.addEventListener("pointermove", (e) => {
    if (e.pointerId === stickId) moveStick(e);
  });
  stick.addEventListener("pointerup", endStick);
  stick.addEventListener("pointercancel", endStick);
  stick.addEventListener("lostpointercapture", endStick);

  // 画面の右側スワイプでカメラを回す
  let swipeId: number | null = null;
  let lastX = 0;
  let lastY = 0;
  zone.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    swipeId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    zone.setPointerCapture(e.pointerId);
  });
  zone.addEventListener("pointermove", (e) => {
    if (e.pointerId !== swipeId) return;
    input.addDrag((e.clientX - lastX) * TOUCH.swipeScale, (e.clientY - lastY) * TOUCH.swipeScale);
    lastX = e.clientX;
    lastY = e.clientY;
  });
  const endSwipe = (e: PointerEvent): void => {
    if (e.pointerId === swipeId) swipeId = null;
  };
  zone.addEventListener("pointerup", endSwipe);
  zone.addEventListener("pointercancel", endSwipe);
  zone.addEventListener("lostpointercapture", endSwipe);

  dodge.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    input.queueDodge();
  });

  // 攻撃ボタン：押している間は続けて攻撃する
  let attackId: number | null = null;
  attack.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    attackId = e.pointerId;
    attack.setPointerCapture(e.pointerId);
    input.pressAttack();
  });
  const endAttack = (e: PointerEvent): void => {
    if (e.pointerId !== attackId) return;
    attackId = null;
    input.releaseAttack();
  };
  attack.addEventListener("pointerup", endAttack);
  attack.addEventListener("pointercancel", endAttack);
  attack.addEventListener("lostpointercapture", endAttack);

  // 指を離した知らせが要素に届かなかったときの保険：画面全体で受け取る
  const endAny = (e: PointerEvent): void => {
    endStick(e);
    endSwipe(e);
    endAttack(e);
  };
  window.addEventListener("pointerup", endAny);
  window.addEventListener("pointercancel", endAny);
  // 画面が隠れた・アプリを切り替えた・メニューが開いたときなどは、全部止める
  const resetAll = (): void => {
    resetStick();
    swipeId = null;
    if (attackId !== null) {
      attackId = null;
      input.releaseAttack();
    }
  };
  window.addEventListener("blur", resetAll);
  window.addEventListener("pagehide", resetAll);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) resetAll();
  });
  // 指が1本も触れていないのに動いたままなら止める（iOS で知らせが抜けたときの最後の保険）
  window.addEventListener("touchend", (e) => {
    if (e.touches.length === 0) resetAll();
  });
  window.addEventListener("touchcancel", (e) => {
    if (e.touches.length === 0) resetAll();
  });
}
