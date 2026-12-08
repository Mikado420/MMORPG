import type { Scene } from "@babylonjs/core/scene";
import type { JobId } from "@mmorpg/shared";
import { CharAnimator } from "./character/charAnim";
import { CHAR_COLORS } from "./character/charConfig";
import { CharModel, type CharLook } from "./character/charModel";

/** 自分か、ほかの人か（服の色を変えて見分ける） */
export type Who = "self" | "remote";

/** 職業ごとの見た目：剣士は剣と軽い鎧、魔道士は杖とローブ・帽子、ほかの4職業は武器の形で見分ける */
export function playerLook(job: JobId, who: Who, weaponTier = 0): CharLook {
  return { ...baseLook(job, who), weaponTier };
}

function baseLook(job: JobId, who: Who): CharLook {
  const c = CHAR_COLORS[who][job];
  const hair = CHAR_COLORS.hair[who];
  if (job === "mage") return { ...c, hair, outfit: "robe", weapon: "staff", hat: true, detailed: true };
  if (job === "gladiator") return { ...c, hair, outfit: "armor", weapon: "greatsword", detailed: true };
  if (job === "thief") return { ...c, hair, outfit: "armor", weapon: "daggers", detailed: true };
  if (job === "hunter") return { ...c, hair, outfit: "armor", weapon: "bow", detailed: true };
  if (job === "cleric") return { ...c, hair, outfit: "robe", weapon: "lyre", hat: false, detailed: true };
  return { ...c, hair, outfit: "armor", weapon: "sword", detailed: true };
}

/** プレイヤーの体と動き */
export interface PlayerAvatar {
  model: CharModel;
  anim: CharAnimator;
}

/** 人の形のキャラを作る。root は体の中心の高さ（足元＋PLAYER_HEIGHT/2）に置く */
export function createPlayerAvatar(scene: Scene, name: string, job: JobId, who: Who, weaponTier = 0): PlayerAvatar {
  const model = new CharModel(scene, name, playerLook(job, who, weaponTier));
  return { model, anim: new CharAnimator(model) };
}

/** 角度 a から b へ、近い回り方で t だけ進めた角度 */
export function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
