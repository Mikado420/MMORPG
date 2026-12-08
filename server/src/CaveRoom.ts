import {
  CAVE_MAX_PLAYERS,
  CAVE_SAVE_INTERVAL_MS,
  CLOSE_CODE_CAVE_DENIED,
  CLOSE_CODE_REPLACED,
  WORLD_ROOM_NAME,
  dungeonOfCaveId,
  isCaveId,
  isSaveToken,
  type PlayerSave,
} from "@mmorpg/shared";
import type { CaveSim } from "./caveSim";
import { createDungeonSim } from "./dungeonSims";
import type { RoomEnv } from "./env";
import { GameRoom, type RawMessage } from "./gameRoom";
import { PlayerProgress } from "./playerProgress";
import { routeCommon } from "./routeMessage";
import { WorldLink } from "./worldLink";

/** 接続がまだ開いているか */
const isOpen = (ws: WebSocket): boolean => ws.readyState === 1;

/** 洞窟が使われはじめた印を、洞窟の保存領域に書くときのキー */
const USED_KEY = "used";

/**
 * ダンジョン（D1 ゴブリンの洞窟・D2 湖底の遺跡）の部屋（入った人たちごとに1つの Durable Object。
 * 名前は外の部屋が決めた洞窟の番号で、番号の前に付く名前でどのダンジョンかが決まる）。
 * 記録の持ち主は外の部屋（WorldRoom）で、洞窟は入っている間だけ記録を預かる（server/src/caveLeases.ts）：
 * - 入るとき：外の部屋から、この洞窟に預けられた記録を受け取る（預けられていなければ入れない）
 * - 入っている間：変わった記録を外の部屋に送って保存してもらう（自分の保存領域には書かない）
 * - 出口から出る・接続が切れる：記録を外の部屋に返す
 * - 外の部屋から返すよう頼まれた（同じ合言葉で外に入ってきた）：その人を洞窟から出し、記録を渡す
 * 誰もいなくなったら、敵や宝箱を作り直して片付け、外の部屋に知らせる
 */
export class CaveRoom extends GameRoom<CaveSim> {
  protected readonly roomName = "CaveRoom";
  /** 入れ替わりの途中で、古い接続と新しい接続が並ぶぶんの余裕をとる */
  protected readonly maxClients = CAVE_MAX_PLAYERS * 2;
  protected override readonly saveIntervalMs = CAVE_SAVE_INTERVAL_MS;
  /** この洞窟の番号（はじめの接続の URL で知る） */
  private caveId: string | null = null;
  private link: WorldLink;
  /** 記録を返さずに出す接続（外の部屋が取り戻した・同じ合言葉で入り直した） */
  private noRelease = new Set<string>();
  /** 出口から出る接続（返すときに「入口の前に戻る」印を付ける） */
  private exiting = new Set<string>();
  /**
   * この洞窟が、一度は使われたあとに作り直された（更新・再起動で、敵・宝箱・中の人が消えた）か。
   * そうなったら、同じ番号の洞窟は二度と開かない（宝箱がもう一度開く・記録がずれる、を防ぐ）
   */
  private lost = false;
  /** 誰もいなくなったことの、外の部屋への知らせ（出口から出た人には、届いてから答える） */
  private closing: Promise<void> = Promise.resolve();

  constructor(ctx: DurableObjectState, env: RoomEnv) {
    super(ctx, env);
    this.sim = createDungeonSim("d1");
    this.link = new WorldLink(() => env.WORLD_ROOM.get(env.WORLD_ROOM.idFromName(WORLD_ROOM_NAME)));
    ctx.blockConcurrencyWhile(async () => {
      this.lost = (await ctx.storage.get(USED_KEY)) === true;
    });
  }

  /** テストのときだけ：更新・再起動をまねる（メモリの中身を捨てて作り直される。接続も切れる） */
  testRestart(): void {
    if (this.env.TEST_HOOKS === "1") this.ctx.abort("test restart");
  }

  protected override checkRequest(request: Request): Response | null {
    const id = new URL(request.url).searchParams.get("id");
    if (!isCaveId(id) || (this.caveId && this.caveId !== id)) return new Response("洞窟の番号が違います", { status: 400 });
    if (!this.caveId) {
      this.caveId = id;
      // はじめの接続で、どのダンジョンかが決まる（まだ誰も入っていないので、作り直してよい）
      if (this.sim.size === 0) this.sim = createDungeonSim(dungeonOfCaveId(id));
    }
    return null;
  }

  /** 外の部屋から、この洞窟に預けられた記録を受け取って入れる。預けられていなければ断る */
  protected async hello(ws: WebSocket, id: string, rawToken: unknown): Promise<void> {
    const cave = this.caveId;
    if (!isSaveToken(rawToken) || !cave || this.lost) return this.deny(ws, id);
    const token = rawToken;
    const save = await this.link.checkout(token, cave);
    if (!save) return this.deny(ws, id);
    if (!isOpen(ws)) {
      // 待っているあいだに切れた：受け取った記録はそのまま返す
      await this.link.release(token, cave, save, false);
      return;
    }
    const progress = this.takeOver(ws, token) ?? new PlayerProgress(save);
    // 使われはじめた印（作り直されたあとに、同じ洞窟へ入れないようにする）
    void this.ctx.storage.put(USED_KEY, true);
    this.join(ws, id, token, progress);
    this.sim.setKey(id, token);
  }

  /** 同じ合言葉で入っている古い接続があれば、記録を返さずに切り、その人の記録（最新）を返す */
  private takeOver(ws: WebSocket, token: string): PlayerProgress | null {
    for (const [otherId, t] of this.tokens) {
      if (t !== token) continue;
      const progress = this.sim.progressOf(otherId) ?? null;
      const other = this.ctx.getWebSockets().find((s) => s !== ws && this.idOf(s) === otherId);
      // すぐ入り直すので、記録は返さず、誰もいなくなっても片付けない
      this.noRelease.add(otherId);
      this.kicked.add(otherId);
      this.leave(otherId, true);
      try {
        other?.close(CLOSE_CODE_REPLACED, "replaced");
      } catch {
        // すでに閉じている
      }
      return progress;
    }
    return null;
  }

  private deny(ws: WebSocket, id: string): void {
    this.send(ws, { type: "caveDenied" });
    this.kick(ws, id, CLOSE_CODE_CAVE_DENIED, "not in this cave");
  }

  /** メモリから外れて計算をなくした：記録は外の部屋が保存しているので、外へ戻ってもらう */
  protected lostPlayer(ws: WebSocket, id: string): void {
    this.deny(ws, id);
  }

  protected route(ws: WebSocket, id: string, msg: RawMessage): void {
    if (msg?.type === "leaveCave") {
      void this.leaveCave(ws, id);
      return;
    }
    if (msg?.type === "issueTransfer") {
      void this.issueTransfer(ws, id);
      return;
    }
    routeCommon(this.sim, id, msg, (reply) => this.send(ws, reply));
  }

  /** 引き継ぎコードの発行を外の部屋（記録の持ち主）に頼み、本人にだけ知らせる */
  private async issueTransfer(ws: WebSocket, id: string): Promise<void> {
    const token = this.tokens.get(id);
    if (!token || !this.caveId) return;
    const code = await this.link.issueTransfer(token, this.caveId);
    this.send(ws, code ? { type: "transferCode", ok: true, code } : { type: "transferCode", ok: false });
  }

  /** 出口から外に出る。記録を外の部屋に返し終わってから知らせ、接続を切る */
  private async leaveCave(ws: WebSocket, id: string): Promise<void> {
    const reason = this.sim.leaveCheck(id);
    const token = this.tokens.get(id);
    if (reason || !token) {
      if (reason) this.send(ws, { type: "caveLeave", ok: false, reason });
      return;
    }
    this.exiting.add(id);
    this.kicked.add(id);
    this.leave(id);
    await this.link.flush(token);
    await this.closing;
    this.send(ws, { type: "caveLeave", ok: true });
    try {
      ws.close(1000, "left the cave");
    } catch {
      // すでに閉じている
    }
  }

  protected saveProgress(id: string, token: string, progress: PlayerProgress, leaving: boolean): void {
    const cave = this.caveId;
    if (!cave) return;
    if (this.noRelease.has(id)) {
      if (leaving) this.noRelease.delete(id);
      return;
    }
    const save = progress.toSave();
    if (leaving) {
      void this.link.release(token, cave, save, this.exiting.delete(id));
      return;
    }
    void this.link.save(token, cave, save).then((result) => {
      // 外の部屋が取り戻していた（同じ合言葉で外に入った）：この洞窟からは出す
      if (result === "denied") this.drop(id);
      // 届かなかった：次の保存のときに、変化がなくても送り直す
      if (result === "failed") progress.dirty = true;
    });
  }

  /** 記録を返さずに、その人を洞窟から出す */
  private drop(id: string): void {
    if (!this.sim.has(id)) return;
    this.noRelease.add(id);
    const ws = this.ctx.getWebSockets().find((s) => this.idOf(s) === id);
    if (ws) this.kick(ws, id, CLOSE_CODE_REPLACED, "replaced");
    else this.leave(id);
  }

  /**
   * 外の部屋から呼ばれる（RPC）：同じ合言葉で外に入ってきたので、その人を洞窟から出して最新の記録を渡す。
   * 送りかけの保存・返却が届き終わってから答える。洞窟にいなければ null
   */
  async evict(token: string): Promise<PlayerSave | null> {
    await this.link.flush(token);
    for (const [id, t] of this.tokens) {
      if (t !== token) continue;
      const save = this.sim.progressOf(id)?.toSave() ?? null;
      this.drop(id);
      return save;
    }
    return null;
  }

  protected override sendPrivateUpdates(byId: ReadonlyMap<string, WebSocket>): void {
    for (const [id, msg] of [...this.sim.takeStatusUpdates(), ...this.sim.takeChestResults()]) {
      const ws = byId.get(id);
      if (ws) this.send(ws, msg);
    }
  }

  /** 誰もいなくなった洞窟は片付ける：敵・宝箱を作り直し、外の部屋に知らせる（もう誰も後から入れない） */
  protected override onEmpty(): void {
    this.sim = createDungeonSim(dungeonOfCaveId(this.caveId));
    console.log(`[CaveRoom] 片付けました cave=${this.caveId}`);
    if (this.caveId) this.closing = this.link.closed(this.caveId);
  }
}
