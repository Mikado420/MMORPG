import { JOB_IDS, allImplementedSkills, newPlayerSave, type PlayerSave } from "@mmorpg/shared";

/** テスト用：すべての職業で、今ある技をスキルレベル1で覚えて枠にセットした記録にする（レベルとポイントは見ない） */
export function learnSkills(save: PlayerSave = newPlayerSave("テスト")): PlayerSave {
  for (const j of JOB_IDS) save.skills[j] = allImplementedSkills(j);
  return save;
}
