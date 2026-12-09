import { AUDIO_RULES, clamp01 } from "@mmorpg/shared";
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

const BIG_HIT_FX_KEY = "mmorpg.bigHitFx";

let bigHitFx = true;
try {
  bigHitFx = localStorage.getItem(BIG_HIT_FX_KEY) !== "off";
} catch {
  // 使えないときは、初めの「入」のまま
}

/** 大技が当たったときの、短い停止と画面の揺れが入か（初めは入） */
export function isBigHitFx(): boolean {
  return bigHitFx;
}

export function setBigHitFx(on: boolean): void {
  bigHitFx = on;
  try {
    localStorage.setItem(BIG_HIT_FX_KEY, on ? "on" : "off");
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

/** 夜の光の演出（街の窓・街灯・水晶のまわりの光）が入か。初めは、画質が低いときだけ切 */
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

// 音の設定（全体の音量・効果音の音量・音を消す）。変えたら音のしくみに知らせる
const SOUND_KEY = "mmorpg.sound";
type SoundSave = { master: number; sfx: number; muted: boolean };
const sound: SoundSave = { master: AUDIO_RULES.defaultMaster, sfx: AUDIO_RULES.defaultSfx, muted: false };
try {
  const raw = localStorage.getItem(SOUND_KEY);
  if (raw) {
    const s = JSON.parse(raw) as Partial<SoundSave>;
    if (typeof s.master === "number") sound.master = clamp01(s.master);
    if (typeof s.sfx === "number") sound.sfx = clamp01(s.sfx);
    if (typeof s.muted === "boolean") sound.muted = s.muted;
  }
} catch {
  // 使えない・壊れているときは、初めの値のまま
}
const soundListeners = new Set<() => void>();

export function soundSettings(): Readonly<SoundSave> {
  return sound;
}

export function onSoundSettings(fn: () => void): void {
  soundListeners.add(fn);
}

export function setSoundSettings(patch: Partial<SoundSave>): void {
  if (patch.master !== undefined) sound.master = clamp01(patch.master);
  if (patch.sfx !== undefined) sound.sfx = clamp01(patch.sfx);
  if (patch.muted !== undefined) sound.muted = patch.muted;
  try {
    localStorage.setItem(SOUND_KEY, JSON.stringify(sound));
  } catch {
    // 保存できなくても、今回の間は有効
  }
  for (const fn of soundListeners) fn();
}
