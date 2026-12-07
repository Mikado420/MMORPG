import type { PlayerSave } from "@mmorpg/shared";
import type { WorldRoom } from "./WorldRoom";

/**
 * 洞窟の部屋から外の部屋（記録の持ち主）への呼び出し（Durable Object の RPC）。
 * 同じ合言葉の呼び出しは、送った順に1つずつ届ける（古い保存が新しい保存のあとに届いて巻き戻らないように）
 */
export class WorldLink {
  /** 合言葉ごとの、最後に送った呼び出し */
  private chains = new Map<string, Promise<unknown>>();

  constructor(private world: () => DurableObjectStub<WorldRoom>) {}

  /** 預けてもらった記録を受け取る（預けられていなければ null） */
  checkout(token: string, cave: string): Promise<PlayerSave | null> {
    return this.queue(token, () => this.world().caveCheckout(token, cave) as Promise<PlayerSave | null>, null);
  }

  /** 途中の記録を保存してもらう。預け先がもう違う（外の部屋が取り戻した）なら false */
  save(token: string, cave: string, save: PlayerSave): Promise<boolean> {
    // 届かなかったときは、次の保存でまた送る（遊びは続ける）
    return this.queue(token, () => this.world().caveSave(token, cave, save), true);
  }

  /** 記録を返す（出口から出たときは exited） */
  release(token: string, cave: string, save: PlayerSave, exited: boolean): Promise<boolean> {
    return this.queue(token, () => this.world().caveRelease(token, cave, save, exited), false);
  }

  /** その合言葉の、送りかけの呼び出しが全部届くまで待つ */
  async flush(token: string): Promise<void> {
    await this.chains.get(token);
  }

  /** 引き継ぎコードを発行してもらう（預け先が違う・届かないときは null） */
  async issueTransfer(token: string, cave: string): Promise<string | null> {
    try {
      return await this.world().caveIssueTransfer(token, cave);
    } catch (e) {
      console.error("[CaveRoom] 引き継ぎコードを発行してもらえませんでした", e);
      return null;
    }
  }

  /** 洞窟から誰もいなくなったことを知らせる */
  async closed(cave: string): Promise<void> {
    try {
      await this.world().caveClosed(cave);
    } catch (e) {
      console.error("[CaveRoom] 外の部屋に知らせられませんでした", e);
    }
  }

  private queue<T>(token: string, job: () => Promise<T>, fallback: T): Promise<T> {
    const prev = this.chains.get(token) ?? Promise.resolve();
    const next = prev.then(job).catch((e: unknown) => {
      console.error("[CaveRoom] 外の部屋を呼べませんでした", e);
      return fallback;
    });
    this.chains.set(token, next);
    void next.finally(() => {
      if (this.chains.get(token) === next) this.chains.delete(token);
    });
    return next;
  }
}
