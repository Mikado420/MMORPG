/** 端末に保存する、遊び方の設定（持ち物の画面の「設定」で変える） */
const AUTO_AIM_KEY = "mmorpg.autoAim";

let autoAim = true;
try {
  autoAim = localStorage.getItem(AUTO_AIM_KEY) !== "off";
} catch {
  // localStorage が使えないときは、初めの「入」のまま
}

/** 攻撃の自動追従が入か（初めは入） */
export function isAutoAim(): boolean {
  return autoAim;
}

export function setAutoAim(on: boolean): void {
  autoAim = on;
  try {
    localStorage.setItem(AUTO_AIM_KEY, on ? "on" : "off");
  } catch {
    // 保存できなくても、今回の間は有効
  }
}
