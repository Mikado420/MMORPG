import "./transfer.css";
import { formatTransferCode, type TransferCodeMessage } from "@mmorpg/shared";

/**
 * 持ち物の画面に入れる、引き継ぎコードの部分。発行（再発行）のボタンと、発行したコード。
 * コードは server にはハッシュでしか残らないので、発行した直後のこの画面でだけ見られる
 */
export class TransferSection {
  readonly el = document.createElement("div");
  /** 発行したいとき呼ばれる */
  onIssue: () => void = () => {};
  private codeRow: HTMLDivElement;
  private codeText: HTMLSpanElement;
  private copyBtn: HTMLButtonElement;
  private issueBtn: HTMLButtonElement;
  private note: HTMLDivElement;
  private code = "";

  constructor() {
    this.el.className = "bag-transfer";
    this.el.innerHTML = `
      <div class="menu-sec-title">引き継ぎコード</div>
      <div class="transfer-code" hidden><span></span><button type="button" class="transfer-copy">コピー</button></div>
      <div class="transfer-note"></div>
      <button type="button" class="transfer-issue">発行する</button>`;
    const q = <T extends Element>(sel: string) => this.el.querySelector<T>(sel)!;
    this.codeRow = q<HTMLDivElement>(".transfer-code");
    this.codeText = q<HTMLSpanElement>(".transfer-code span");
    this.copyBtn = q<HTMLButtonElement>(".transfer-copy");
    this.issueBtn = q<HTMLButtonElement>(".transfer-issue");
    this.note = q<HTMLDivElement>(".transfer-note");
    this.issueBtn.addEventListener("click", () => {
      this.issueBtn.disabled = true;
      this.onIssue();
    });
    this.copyBtn.addEventListener("click", () => void this.copy());
    this.setOnline(false);
  }

  /** 接続の状態が変わったら呼ぶ（オフラインでは発行できない） */
  setOnline(online: boolean): void {
    this.issueBtn.hidden = !online;
    this.issueBtn.disabled = false;
    if (!online && !this.code) this.note.textContent = "サーバーにつながると発行できます";
    else if (!this.code) this.note.textContent = "別の端末で同じキャラを遊ぶためのコード。発行し直すと前のコードは使えません";
  }

  /** server から発行の結果が届いたら呼ぶ */
  set(msg: TransferCodeMessage): void {
    this.issueBtn.disabled = false;
    if (!msg.ok) {
      this.note.textContent = "発行できませんでした。もう一度ためしてください";
      return;
    }
    this.code = formatTransferCode(msg.code);
    this.codeText.textContent = this.code;
    this.codeRow.hidden = false;
    this.issueBtn.textContent = "再発行する";
    this.note.textContent = "別の端末の最初の画面の「引き継ぐ」で入れてください。人には教えないでください";
  }

  private async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.code);
      this.copyBtn.textContent = "コピーしました";
    } catch {
      this.copyBtn.textContent = "コピーできません";
    }
    setTimeout(() => (this.copyBtn.textContent = "コピー"), 1500);
  }
}
