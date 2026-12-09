import type { EnemyKind } from "./enemyDefs.js";
import type { SkillIconKind } from "./skillIcon.js";
import { skillIconKind } from "./skillIcon.js";
import type { JobId } from "./save.js";
import type { SkillId } from "./skills.js";
import { SKILL_TREES } from "./skillTrees.js";
import type { ExtSkillId } from "./treeSkills.js";

/** スキルの音の種類（アイコンの種類ごとに1つ。client の音の一覧に同じ名前がある） */
export type SkillSoundId =
  | "skillSlash" | "skillThrust" | "skillJump" | "skillGuard" | "skillFire" | "skillWater" | "skillWind" | "skillEarth"
  | "skillLight" | "skillHeal" | "skillBuff" | "skillTrap" | "skillSummon" | "skillShot" | "skillShadow" | "skillSong";

/** アイコンの種類 → スキルの音（パッシブは使うものではないので音なし） */
export const SKILL_SOUND: Record<Exclude<SkillIconKind, "passive">, SkillSoundId> = {
  slash: "skillSlash",
  thrust: "skillThrust",
  jump: "skillJump",
  guard: "skillGuard",
  fire: "skillFire",
  water: "skillWater",
  wind: "skillWind",
  earth: "skillEarth",
  light: "skillLight",
  heal: "skillHeal",
  buff: "skillBuff",
  trap: "skillTrap",
  summon: "skillSummon",
  shot: "skillShot",
  shadow: "skillShadow",
  song: "skillSong",
};

type Node = (typeof SKILL_TREES)[JobId][number];

/** スキル1つの音。パッシブは null */
export function skillSoundOfNode(node: Node): SkillSoundId | null {
  const kind = skillIconKind(node);
  return kind === "passive" ? null : SKILL_SOUND[kind];
}

/** 今ある2つの技（職業ごとの 1・2 番）の音 */
export function implSkillSound(job: JobId, skill: SkillId): SkillSoundId | null {
  const node = SKILL_TREES[job].find((n) => n.impl === skill);
  return node ? skillSoundOfNode(node) : null;
}

/** スキルツリーの新しいスキルの音 */
export function extSkillSound(job: JobId, ext: ExtSkillId): SkillSoundId | null {
  const node = SKILL_TREES[job].find((n) => n.ext === ext);
  return node ? skillSoundOfNode(node) : null;
}

/** 敵の声（種類ごとに大まかに分ける）。client の音の一覧に同じ名前がある */
export type EnemySoundId =
  | "enemySlime" | "enemyBeast" | "enemyGoblin" | "enemyWing" | "enemyBone" | "enemyDragon" | "enemyGolem" | "enemyPlant" | "enemySpirit";

/** 敵の種類 → 声（構えたとき・突進のとき・倒れたときに鳴る。ボスは構えたときに、さらに知らせの音が重なる） */
export const ENEMY_SOUND: Record<EnemyKind, EnemySoundId> = {
  scarecrow: "enemyPlant",
  slime: "enemySlime",
  rabbit: "enemyBeast",
  wild_dog: "enemyBeast",
  boar: "enemyBeast",
  goblin: "enemyGoblin",
  boar_king: "enemyBeast",
  goblin_archer: "enemyGoblin",
  goblin_shaman: "enemyGoblin",
  goblin_chief: "enemyGoblin",
  lake_frog: "enemySlime",
  giant_catfish: "enemyBeast",
  water_spirit: "enemySpirit",
  ruin_golem: "enemyGolem",
  ruin_guardian: "enemyGolem",
  forest_wolf: "enemyBeast",
  poison_shroom: "enemyPlant",
  treant: "enemyPlant",
  mushroom_king: "enemyPlant",
  king_clone: "enemyPlant",
  mist_eagle: "enemyWing",
  rock_lizard: "enemyBeast",
  harpy: "enemyWing",
  crystal_slime: "enemySlime",
  mist_lord: "enemyDragon",
  moss_guardian: "enemyGolem",
  forest_guardian: "enemyBeast",
  forest_spirit: "enemySpirit",
  shipwreck_ghost: "enemySpirit",
  walking_scarecrow: "enemyBone",
  mischief_fairy: "enemyWing",
  skeleton_soldier: "enemyBone",
};
