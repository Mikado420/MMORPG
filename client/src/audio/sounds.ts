import type { SoundId } from "./audioConfig";
import { combatSounds } from "./soundsCombat";
import { enemySounds } from "./soundsEnemy";
import { growthSounds } from "./soundsGrowth";
import { skillSounds } from "./soundsSkill";
import { uiSounds } from "./soundsUi";
import { worldSounds } from "./soundsWorld";
import type { Synth } from "./synth";

/** 音を作る関数（s に音を足していく） */
export type SoundFn = (s: Synth) => void;

export const SOUNDS: Record<SoundId, SoundFn> = { ...uiSounds, ...combatSounds, ...growthSounds, ...skillSounds, ...enemySounds, ...worldSounds };
