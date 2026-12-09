import { audio } from "./audio";

/** メニューや店などの画面（.ui-panel）の中のボタンを押したとき、ボタンの音を鳴らす（タブ・閉じるは別の音がある） */
export function setupUiClick(): void {
  document.addEventListener(
    "click",
    (e) => {
      const b = (e.target as Element | null)?.closest?.("button");
      if (!b || b.disabled || !b.closest(".ui-panel")) return;
      if (b.classList.contains("ui-tab") || b.classList.contains("menu-close")) return;
      audio.play("click");
    },
    true,
  );
}
