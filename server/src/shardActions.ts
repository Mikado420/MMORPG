import {
  EQUIP_DEFS,
  SHARD_REWARD_RANGE,
  SHARD_SERVER_RANGE,
  receptionistSpot,
  shardById,
  type InventoryEntry,
  type ShardClaimResultMessage,
  type ShardResultMessage,
} from "@mmorpg/shared";
import type { PlayerSim } from "./playerSim.js";

/** 風の欠片を拾う。近くにあって、まだ拾っていないときだけ（拾ったら、その人には二度と出ない） */
export function pickShard(sim: PlayerSim, shardId: unknown): ShardResultMessage {
  const id = String(shardId).slice(0, 40);
  const shard = shardById(shardId);
  if (!shard) return { type: "shardResult", shard: id, ok: false, reason: "unknown" };
  if (sim.hp <= 0) return { type: "shardResult", shard: id, ok: false, reason: "dead" };
  if (Math.hypot(shard.x - sim.move.x, shard.z - sim.move.z) > SHARD_SERVER_RANGE) return { type: "shardResult", shard: id, ok: false, reason: "far" };
  if (!sim.progress.recordShard(shard.id)) return { type: "shardResult", shard: id, ok: false, reason: "taken" };
  return { type: "shardResult", shard: id, ok: true, count: sim.progress.shardCount };
}

/**
 * ギルドの受付でごほうびをもらう（受付の近くでだけ）。10・20・30個ぶんが、足りている順に1つずつもらえ、1回ずつしかもらえない。
 * 防具は袋がいっぱいだと受け取れない（もらったことにしない）
 */
export function claimShardReward(sim: PlayerSim): ShardClaimResultMessage {
  const fail = (reason: "dead" | "far" | "none" | "bag"): ShardClaimResultMessage => ({ type: "shardClaimResult", ok: false, reason });
  if (sim.hp <= 0) return fail("dead");
  const spot = receptionistSpot();
  if (Math.hypot(spot.x - sim.move.x, spot.z - sim.move.z) > SHARD_REWARD_RANGE) return fail("far");
  const p = sim.progress;
  const reward = p.claimableShardReward();
  if (!reward) return fail("none");
  if (reward.equip && !p.addGear({ id: reward.equip, quality: 1, plus: 0 })) return fail("bag");
  p.markShardRewardClaimed(reward.count);
  const items: InventoryEntry[] = reward.items.map((i) => ({ ...i }));
  for (const i of items) p.addItem(i.item, i.count);
  p.addGold(reward.gold);
  if (reward.dish) p.learnDish(reward.dish);
  const text = reward.equip ? `${EQUIP_DEFS[reward.equip].name}を受け取りました` : reward.text;
  return { type: "shardClaimResult", ok: true, reward: reward.count, text, gold: reward.gold, items };
}
