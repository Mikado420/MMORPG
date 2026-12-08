import { graphicsLevel } from "./graphics";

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

const NIGHT_FX_KEY = "mmorpg.nightFx";

let nightFx = graphicsLevel() !== "low";
try {
  const saved = localStorage.getItem(NIGHT_FX_KEY);
  if (saved) nightFx = saved === "on";
} catch {
  // 使えないときは、画質に合わせた初めの値のまま
}

/** 夜の光の演出（街の窓・街灯・魔晶のまわりの光）が入か。初めは、画質が低いときだけ切 */
export function isNightFx(): boolean {
  return nightFx;
}

export function setNightFx(on: boolean): void {
  nightFx = on;
  try {
    localStorage.setItem(NIGHT_FX_KEY, on ? "on" : "off");
  } catch {
    // 保存できなくても、今回の間は有効
  }
}
