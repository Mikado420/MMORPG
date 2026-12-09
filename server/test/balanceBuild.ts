import { BALANCE_BUILDS, newPlayerSave, recommendedStats, statPointsLeft, type StatSave, raiseSkill, skillLevelOf, type JobId, type PlayerSave } from "@mmorpg/shared";

/** テスト用：代表的な振り方（BALANCE_BUILDS）で、おすすめ振りのステータスを入れ、そのレベルのポイントの範囲でスキルを上げた記録 */
export function buildSave(job: JobId, level: number, name = "測定", raise = BALANCE_BUILDS[job].raise, stats?: Partial<StatSave>): PlayerSave {
  const save = newPlayerSave(name);
  save.job = job;
  save.jobs[job].level = level;
  const skills = save.skills[job];
  for (const [id, target] of raise) {
    while (skillLevelOf(skills, id) < target && raiseSkill(job, level, skills, id) === null);
  }
  // ステータス：指定がなければ「おすすめ振り」。指定があれば、そのステータスにポイントを全部振る
  const s = save.stats[job];
  if (stats) {
    const total = Object.values(stats).reduce((t, v) => t + (v ?? 0), 0);
    const left = statPointsLeft(level, s);
    for (const [id, v] of Object.entries(stats)) s[id as keyof StatSave] += Math.floor((left * (v ?? 0)) / total);
    const rest = statPointsLeft(level, s);
    const first = Object.keys(stats)[0] as keyof StatSave;
    s[first] += rest;
  } else {
    const add = recommendedStats(job, level, s);
    for (const id of Object.keys(add) as Array<keyof StatSave>) s[id] += add[id];
  }
  return save;
}
