import { BALANCE_BUILDS, newPlayerSave, raiseSkill, skillLevelOf, type JobId, type PlayerSave } from "@mmorpg/shared";

/** テスト用：代表的な振り方（BALANCE_BUILDS）で、そのレベルのポイントの範囲でスキルを上げた記録 */
export function buildSave(job: JobId, level: number, name = "測定", raise = BALANCE_BUILDS[job].raise): PlayerSave {
  const save = newPlayerSave(name);
  save.job = job;
  save.jobs[job].level = level;
  const skills = save.skills[job];
  for (const [id, target] of raise) {
    while (skillLevelOf(skills, id) < target && raiseSkill(job, level, skills, id) === null);
  }
  return save;
}
