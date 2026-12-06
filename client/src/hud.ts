import type { NetStatus } from "./net/network";

/** 画面左上の、接続の状態の表示 */
export class Hud {
  private el: HTMLDivElement;
  private text = "";

  constructor() {
    this.el = document.createElement("div");
    this.el.id = "net-status";
    document.body.appendChild(this.el);
  }

  show(status: NetStatus, playerCount: number): void {
    this.set(label(status, playerCount));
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
      return "サーバーに接続中…（初回は1分ほどかかることがあります）";
    case "online":
      return `オンライン：${playerCount}人`;
    case "failed":
      return "サーバーにつながりません（1人で動作中。再読み込みで再接続）";
  }
}
