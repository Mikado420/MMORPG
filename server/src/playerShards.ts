import { type ShardReward, isDishId, isShardId, nextClaimable } from "@mmorpg/shared";
import { BrewingProgress } from "./playerBrewing.js";

/** 風の欠片の記録を書き換える操作（server だけが行う。H7） */
export class ShardProgress extends BrewingProgress {
  /** 欠片を拾ったことにする（はじめて拾ったなら true。二度目は false） */
  recordShard(id: string): boolean {
    if (!isShardId(id) || this.shards.has(id)) return false;
    this.shards.add(id);
    this.dirty = true;
    return true;
  }

  /** 料理のレシピ書を使って、料理を覚える（すでに使える・知らない料理なら false） */
  learnDish(id: string): boolean {
    if (!isDishId(id) || this.knownDishes().includes(id)) return false;
    this.recipes.push(id);
    this.dirty = true;
    return true;
  }

  /** 石の環を解いたことにする（はじめてなら true） */
  markRingSolved(): boolean {
    if (this.ringSolved) return false;
    this.ringSolved = true;
    this.dirty = true;
    return true;
  }

  /** 石の環を解いたか */
  isRingSolved(): boolean {
    return this.ringSolved;
  }

  /** 拾った数 */
  get shardCount(): number {
    return this.shards.size;
  }

  /** 今もらえるごほうび（なければ null） */
  claimableShardReward(): ShardReward | null {
    return nextClaimable(this.shards.size, this.claimedShardRewards());
  }

  /** ごほうびをもらったことにする（はじめてなら true。1回だけ） */
  markShardRewardClaimed(count: number): boolean {
    if (this.shardRewards.has(count)) return false;
    this.shardRewards.add(count);
    this.dirty = true;
    return true;
  }
}
