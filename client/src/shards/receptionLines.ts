import { SHARD_REWARDS, WIND_SHARD_TOTAL } from "@mmorpg/shared";

/** ギルドの受付の言葉に、風の欠片の話を足す（拾った数と、次のごほうびまでの数） */
export function receptionLines(base: readonly string[], collected: number, rewards: readonly number[]): readonly string[] {
  if (collected <= 0) return [...base, "ところで、草原のあちこちに「風の欠片」という光る結晶が落ちているそうですよ。集めたらごほうびを出しますね。"];
  const next = SHARD_REWARDS.find((r) => !rewards.includes(r.count));
  const state = `風の欠片は ${collected}/${WIND_SHARD_TOTAL} 個ですね。`;
  if (!next) return [...base, `${state}全部集めたなんて、すごい！ごほうびはもう全部お渡ししました。`];
  const owed = collected >= next.count;
  return [...base, owed ? `${state}${next.count}個のごほうび、お渡ししますね！` : `${state}あと ${next.count - collected} 個で、${next.text}をお渡ししますよ。`];
}
