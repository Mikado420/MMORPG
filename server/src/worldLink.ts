import { WORLD_LINK_ATTEMPTS, WORLD_LINK_RETRY_MS, type PlayerSave } from "@mmorpg/shared";

/** 外の部屋（WorldRoom）のうち、洞窟から呼ぶもの（Durable Object の RPC なので、どれも Promise で返る） */
export interface WorldApi {
  caveCheckout(token: string, cave: string): Promise<PlayerSave | null>;
  caveSave(token: string, cave: string, save: PlayerSave): Promise<boolean>;
  caveRelease(token: string, cave: string, save: PlayerSave, exited: boolean): Promise<boolean>;
  caveIssueTransfer(token: string, cave: string): Promise<string | null>;
  caveClosed(cave: string): Promise<void>;
}

/** 外の部屋への呼び出しの結果。failed は、やり直しても届かなかったとき */
export type LinkResult = "ok" | "denied" | "failed";

/** やり直しの回数と間隔（テストでは短くする） */
export interface LinkRetry {
  attempts: number;
  delayMs: number;
}

const DEFAULT_RETRY: LinkRetry = { attempts: WORLD_LINK_ATTEMPTS, delayMs: WORLD_LINK_RETRY_MS };

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * 洞窟の部屋から外の部屋（記録の持ち主）への呼び出し（Durable Object の RPC）。
 * - 同じ合言葉の呼び出しは、送った順に1つずつ届ける（古い保存が新しい保存のあとに届いて巻き戻らないように）
 * - 届かなかった（外の部屋が更新・再起動の最中など）ときは、少し待ってやり直す。
 *   やり直しで同じ呼び出しが2回届いても、保存は全部入りの記録の上書き、返却は預け先の確認つきなので、増えたり戻ったりしない
 * - 順番待ちのあいだに溜まった保存は、いちばん新しい記録1つにまとめる
 */
export class WorldLink {
  /** 合言葉ごとの、最後に送った呼び出し */
  private chains = new Map<string, Promise<unknown>>();
  /** 合言葉ごとの、まだ送りはじめていない保存（あとから来た記録で置き換える） */
  private waitingSaves = new Map<string, { save: PlayerSave; promise: Promise<LinkResult> }>();

  constructor(
    private world: () => WorldApi,
    private retry: LinkRetry = DEFAULT_RETRY,
  ) {}

  /** 預けてもらった記録を受け取る（預けられていなければ null。届かなければ入れない） */
  checkout(token: string, cave: string): Promise<PlayerSave | null> {
    return this.queue(token, () => this.world().caveCheckout(token, cave), null);
  }

  /** 途中の記録を保存してもらう。denied は、預け先がもう違う（外の部屋が取り戻した） */
  save(token: string, cave: string, save: PlayerSave): Promise<LinkResult> {
    const waiting = this.waitingSaves.get(token);
    if (waiting) {
      waiting.save = save;
      return waiting.promise;
    }
    const entry = { save, promise: undefined as unknown as Promise<LinkResult> };
    entry.promise = this.queue<LinkResult>(
      token,
      async () => {
        this.waitingSaves.delete(token);
        return (await this.world().caveSave(token, cave, entry.save)) ? "ok" : "denied";
      },
      "failed",
    );
    this.waitingSaves.set(token, entry);
    return entry.promise;
  }

  /** 記録を返す（出口から出たときは exited）。denied は、預け先がもう違う */
  release(token: string, cave: string, save: PlayerSave, exited: boolean): Promise<LinkResult> {
    return this.queue<LinkResult>(
      token,
      async () => ((await this.world().caveRelease(token, cave, save, exited)) ? "ok" : "denied"),
      "failed",
    );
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
    const next = prev.then(() => this.attempt(job, fallback));
    this.chains.set(token, next);
    void next.finally(() => {
      if (this.chains.get(token) === next) this.chains.delete(token);
    });
    return next;
  }

  /** 届くまで、決まった回数までやり直す */
  private async attempt<T>(job: () => Promise<T>, fallback: T): Promise<T> {
    for (let i = 1; ; i++) {
      try {
        return await job();
      } catch (e) {
        console.error(`[CaveRoom] 外の部屋を呼べませんでした（${i}/${this.retry.attempts}）`, e);
        if (i >= this.retry.attempts) return fallback;
        await wait(this.retry.delayMs);
      }
    }
  }
}
