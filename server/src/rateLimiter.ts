import { MAX_MESSAGES_PER_SECOND } from "@mmorpg/shared";

/** 1つの接続の、メッセージの数を数える（送りすぎを防ぐ） */
interface RateCounter {
  windowStart: number;
  count: number;
}

/** 接続ごとに、1秒あたりのメッセージの数を数える */
export class RateLimiter {
  private rates = new Map<string, RateCounter>();

  /** 1秒ごとに数え直し、上限（MAX_MESSAGES_PER_SECOND）以内なら true */
  allow(id: string, now = Date.now()): boolean {
    let r = this.rates.get(id);
    if (!r || now - r.windowStart >= 1000) {
      r = { windowStart: now, count: 0 };
      this.rates.set(id, r);
    }
    r.count++;
    return r.count <= MAX_MESSAGES_PER_SECOND;
  }

  forget(id: string): void {
    this.rates.delete(id);
  }
}
