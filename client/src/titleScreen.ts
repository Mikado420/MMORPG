import "./title.css";
import { TRANSFER_CODE_LENGTH, normalizeTransferCode, type TransferFailReason } from "@mmorpg/shared";
import { redeemTransfer } from "./net/transferApi";
import { loadToken, storeToken } from "./net/savedToken";

/** 引き継げなかったときの説明 */
const FAIL_TEXT: Record<TransferFailReason | "network", string> = {
  invalid: `英数字${TRANSFER_CODE_LENGTH}文字のコードを入れてください`,
  wrong: "コードが違います。発行し直していないか確かめてください",
  locked: "間違いが多いため、しばらく試せません。時間をおいてください",
  old: "古いデータのため使えません",
  network: "サーバーにつながりませんでした",
};

/**
 * 最初の画面。「はじめから」（この端末にキャラがいれば「つづきから」）と「引き継ぐ」を出す。
 * 引き継ぐでは、コードを server に確かめ、合っていれば（この端末にほかのキャラがいれば確かめてから）
 * そのキャラの合言葉を端末に保存する。遊び始めるときに返す
 */
export function showTitleScreen(serverUrl: string): Promise<void> {
  const root = document.createElement("div");
  root.id = "title-screen";
  const hasChara = loadToken() !== undefined;
  root.innerHTML = `
    <div class="title-box">
      <div class="title-name">MMORPG（仮）</div>
      <div class="title-menu">
        <button type="button" class="title-start">${hasChara ? "つづきから" : "はじめから"}</button>
        <button type="button" class="title-transfer">引き継ぐ</button>
      </div>
      <form class="title-form" hidden>
        <div class="title-label">引き継ぎコード（英数字${TRANSFER_CODE_LENGTH}文字）</div>
        <input type="text" maxlength="${TRANSFER_CODE_LENGTH * 2}" placeholder="XXXX-XXXX-XXXX" autocomplete="off"
          autocapitalize="characters" spellcheck="false" enterkeyhint="done" />
        <div class="title-note">別の端末の「持ち物」で発行したコードを入れてください</div>
        <div class="title-buttons"><button type="submit">引き継ぐ</button><button type="button" class="title-back">もどる</button></div>
        <div class="title-error"></div>
      </form>
      <div class="title-confirm" hidden>
        <div class="title-note">このコードのキャラで遊びます。今この端末で遊んでいるキャラは、この端末からは使えなくなります。よろしいですか？</div>
        <div class="title-buttons"><button type="button" class="title-yes">引き継ぐ</button><button type="button" class="title-no">やめる</button></div>
      </div>
    </div>`;
  document.body.appendChild(root);
  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
  const menu = q<HTMLDivElement>(".title-menu");
  const form = q<HTMLFormElement>(".title-form");
  const input = q<HTMLInputElement>(".title-form input");
  const error = q<HTMLDivElement>(".title-error");
  const submit = q<HTMLButtonElement>(".title-form button[type=submit]");
  const confirm = q<HTMLDivElement>(".title-confirm");
  /** 確かめ済みで、まだ保存していない合言葉 */
  let pending: string | null = null;

  const show = (part: "menu" | "form" | "confirm") => {
    menu.hidden = part !== "menu";
    form.hidden = part !== "form";
    confirm.hidden = part !== "confirm";
  };

  return new Promise<void>((resolve) => {
    const start = () => {
      root.remove();
      resolve();
    };
    q<HTMLButtonElement>(".title-start").addEventListener("click", start);
    q<HTMLButtonElement>(".title-transfer").addEventListener("click", () => {
      error.textContent = "";
      show("form");
      input.focus();
    });
    q<HTMLButtonElement>(".title-back").addEventListener("click", () => show("menu"));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      void (async () => {
        const code = normalizeTransferCode(input.value);
        if (!code) {
          error.textContent = FAIL_TEXT.invalid;
          return;
        }
        submit.disabled = true;
        error.textContent = "確かめています…";
        const result = await redeemTransfer(serverUrl, code);
        submit.disabled = false;
        if (!result || !result.ok) {
          error.textContent = FAIL_TEXT[result ? result.reason : "network"];
          return;
        }
        error.textContent = "";
        input.blur();
        const current = loadToken();
        if (current && current !== result.token) {
          pending = result.token;
          show("confirm");
          return;
        }
        storeToken(result.token);
        start();
      })();
    });
    q<HTMLButtonElement>(".title-yes").addEventListener("click", () => {
      if (pending) storeToken(pending);
      start();
    });
    q<HTMLButtonElement>(".title-no").addEventListener("click", () => {
      pending = null;
      show("menu");
    });
  });
}
