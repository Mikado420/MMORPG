import type { NetStatus } from "./net/network";

/** 画面左上の、接続の状態と自分の HP の表示 */
export class Hud {
  private el: HTMLDivElement;
  private text = "";
  private hpFill: HTMLDivElement;
  private hpText: HTMLDivElement;
  private hpLabel = "";

  constructor() {
    this.el = document.createElement("div");
    this.el.id = "net-status";
    document.body.appendChild(this.el);

    const hp = document.createElement("div");
    hp.id = "self-hp";
    hp.innerHTML = `<div id="self-hp-fill"></div><div id="self-hp-text"></div>`;
    document.body.appendChild(hp);
    this.hpFill = hp.querySelector<HTMLDivElement>("#self-hp-fill")!;
    this.hpText = hp.querySelector<HTMLDivElement>("#self-hp-text")!;
  }

  show(status: NetStatus, playerCount: number): void {
    this.set(label(status, playerCount));
  }

  /** 自分の HP のバー */
  showHp(hp: number, maxHp: number): void {
    const text = `HP ${hp} / ${maxHp}`;
    if (text === this.hpLabel) return;
    this.hpLabel = text;
    this.hpText.textContent = text;
    this.hpFill.style.width = `${(100 * Math.max(0, hp)) / maxHp}%`;
  }

  private set(text: string): void {
    if (text === this.text) return;
    this.text = text;
    this.el.textContent = text;
  }
}

function label(status: NetStatus, playerCount: number): string {
  switch (status) {
    case "offline":
      return "オフライン（1人で動作中）";
    case "connecting":
      return "サーバーに接続中…";
    case "online":
      return `オンライン：${playerCount}人`;
    case "failed":
      return "サーバーにつながりません（1人で動作中。再読み込みで再接続）";
  }
}
