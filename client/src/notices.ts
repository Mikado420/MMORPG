import { audio } from "./audio/audio";
import { NOTICE_UI } from "./sceneConfig";

/** 画面の上の真ん中に、短いお知らせを出す（アイテムを拾った、レベルが上がった など） */
export class Notices {
  private root: HTMLDivElement;

  constructor() {
    this.root = document.createElement("div");
    this.root.id = "notices";
    document.body.appendChild(this.root);
  }

  /** お知らせを出す。big なら大きく目立たせる。quiet なら知らせの音は鳴らさない（拾った音などが別にあるとき） */
  show(text: string, big = false, quiet = false): void {
    if (!quiet) audio.play("notice");
    const el = document.createElement("div");
    el.className = big ? "ui-band notice big" : "ui-band notice";
    el.textContent = text;
    this.root.appendChild(el);
    while (this.root.childElementCount > NOTICE_UI.max) this.root.firstElementChild?.remove();
    el.style.animationDuration = `${NOTICE_UI.sec}s`;
    el.addEventListener("animationend", () => el.remove());
  }
}
