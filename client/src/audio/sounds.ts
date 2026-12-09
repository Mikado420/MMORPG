import type { SoundId } from "./audioConfig";
import { combatSounds } from "./soundsCombat";
import { growthSounds } from "./soundsGrowth";
import { uiSounds } from "./soundsUi";
import type { Synth } from "./synth";

/** 音を作る関数（s に音を足していく） */
export type SoundFn = (s: Synth) => void;

export const SOUNDS: Record<SoundId, SoundFn> = { ...uiSounds, ...combatSounds, ...growthSounds };
