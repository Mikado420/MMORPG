import {
  CAVE_EVICT_TIMEOUT_MS,
  CAVE_RETURN_WINDOW_MS,
  CLOSE_CODE_REPLACED,
  CLOSE_CODE_TO_CAVE,
  DUNGEON_ENTRANCES,
  WORLD_ROOM_MAX_CLIENTS,
  dungeonOfCaveId,
  isDungeonId,
  isSaveToken,
  migrateSave,
  type PlayerSave,
  type TransferResult,
} from "@mmorpg/shared";
import { CaveLeases } from "./caveLeases";
import { CaveRegistry } from "./caveRegistry";
import type { RoomEnv } from "./env";
import { GameRoom, type RawMessage } from "./gameRoom";
import { PlayerProgress } from "./playerProgress";
import { PlayerStore } from "./playerStore";
import { routeMessage } from "./routeMessage";
import { loadHeights } from "./terrainData";
import { TransferStore } from "./transferStore";
import { WorldSim } from "./worldSim";

/** 接続がまだ開いているか */
const isOpen = (ws: WebSocket): boolean => ws.readyState === 1;

/** ms ミリ秒たっても終わらなければ null にする */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

/**
 * 第1大陸の部屋（1つの部屋＝1つの Durable Object）。接続・配信の仕組みは GameRoom。
 * プレイヤーの記録の持ち主で、記録はこの部屋の保存領域（SQLite）に、合言葉ごとに保存する。
 * 洞窟に入るときは記録を洞窟に預け、預けている間は自分では読み込まない（server/src/caveLeases.ts）
 */
export class WorldRoom extends GameRoom<WorldSim> {
  protected readonly roomName = "WorldRoom";
  protected readonly maxClients = WORLD_ROOM_MAX_CLIENTS;
  private store: PlayerStore;
  private leases: CaveLeases;
  private transfers: TransferStore;
  private caves = new CaveRegistry();

  constructor(ctx: DurableObjectState, env: RoomEnv) {
    super(ctx, env);
    this.store = new PlayerStore(ctx.storage.sql);
    this.leases = new CaveLeases(ctx.storage.sql);
    this.transfers = new TransferStore(ctx.storage.sql);
    // 地形を読み込み終わるまで、入室やメッセージの処理を待たせる
    ctx.blockConcurrencyWhile(async () => {
      this.sim = new WorldSim(await loadHeights());
    });
  }

  /**
   * 合言葉を受け取って入室させる。
   * - 洞窟に預けている合言葉なら、先に洞窟から記録を返してもらう
   * - 知っている合言葉なら、その記録で入る（同じ合言葉で入っている古い接続は切り、記録を引き継ぐ）
   * - 合言葉がない・知らない合言葉なら、新しい合言葉とはじめての記録を作る
   * - 洞窟の出口から出てきたところなら、そのダンジョンの入口の前（D2 は湖畔の村の桟橋）に立つ
   */
  protected async hello(ws: WebSocket, id: string, rawToken: unknown): Promise<void> {
    let token = isSaveToken(rawToken) ? rawToken : null;
    if (token && this.leases.caveOf(token)) {
      await this.takeBackFromCave(token);
      if (!isOpen(ws)) return;
    }
    let progress: PlayerProgress | null = null;
    if (token) progress = this.takeOver(ws, token) ?? this.loadProgress(token);
    if (!token || !progress) {
      token = this.store.issueToken();
      progress = new PlayerProgress();
      this.store.save(token, progress.toSave());
      console.log(`[WorldRoom] 新しい合言葉を発行 id=${id}`);
    }
    const back = this.leases.takeReturn(token, Date.now(), CAVE_RETURN_WINDOW_MS);
    const gate = back === null ? null : DUNGEON_ENTRANCES[dungeonOfCaveId(back)];
    this.join(ws, id, token, progress, gate ? { x: gate.returnX, z: gate.returnZ } : undefined);
  }

  /** 洞窟に預けた記録を返してもらう。洞窟が答えないときは、この部屋に保存してある記録で取り戻す */
  private async takeBackFromCave(token: string): Promise<void> {
    const cave = this.leases.caveOf(token);
    if (!cave) return;
    let save: PlayerSave | null = null;
    try {
      const stub = this.env.CAVE_ROOM.get(this.env.CAVE_ROOM.idFromName(cave));
      save = await withTimeout(stub.evict(token) as Promise<PlayerSave | null>, CAVE_EVICT_TIMEOUT_MS);
    } catch (e) {
      console.error("[WorldRoom] 洞窟が記録を返せませんでした", e);
    }
    // 洞窟がその人を知らない・答えない：洞窟が更新・再起動で作り直されたので、もう誰も入れない
    if (!save) this.caves.close(cave);
    // 待っているあいだに洞窟が返しに来ていたら、そちらがもう保存してある
    if (this.leases.caveOf(token) !== cave) return;
    const clean = save ? migrateSave(save) : null;
    if (clean) this.store.save(token, clean);
    this.leases.reclaim(token);
  }

  /** 同じ合言葉で入っている古い接続があれば切り、その人の記録（最新）を返す */
  private takeOver(ws: WebSocket, token: string): PlayerProgress | null {
    for (const other of this.ctx.getWebSockets()) {
      const att = this.attachmentOf(other);
      if (other === ws || att?.token !== token) continue;
      const progress = this.sim.progressOf(att.id) ?? null;
      console.log(`[WorldRoom] 同じ合言葉で入り直したため、古い接続を切る id=${att.id}`);
      this.kick(other, att.id, CLOSE_CODE_REPLACED, "replaced");
      if (progress) return progress;
    }
    return null;
  }

  private loadProgress(token: string): PlayerProgress | null {
    const save = this.store.load(token);
    return save ? new PlayerProgress(save) : null;
  }

  /** メモリから外れたあとに起こされたときは、保存した記録で入り直したことにする（洞窟に預けていなければ） */
  protected lostPlayer(ws: WebSocket, id: string, token: string): void {
    if (this.leases.caveOf(token)) {
      this.kick(ws, id, CLOSE_CODE_REPLACED, "in a cave");
      return;
    }
    this.join(ws, id, token, this.loadProgress(token) ?? new PlayerProgress());
  }

  protected route(ws: WebSocket, id: string, msg: RawMessage): void {
    if (msg?.type === "enterCave") {
      this.enterCave(ws, id, msg.dungeon);
      return;
    }
    if (msg?.type === "issueTransfer") {
      void this.issueTransfer(ws, id);
      return;
    }
    routeMessage(this.sim, id, msg, (reply) => this.send(ws, reply));
  }

  /**
   * ダンジョンの入口（D1 は洞窟の入口、D2 は湖畔の村の船頭のそば）で、ダンジョンに入る。
   * 記録を保存してから洞窟に預け、この部屋からは出して接続を切る（client は洞窟の部屋へつなぎ直す）
   */
  private enterCave(ws: WebSocket, id: string, rawDungeon: unknown): void {
    const token = this.tokens.get(id);
    const me = this.sim.stateOf(id);
    if (!token || !me) return;
    // 付いていなければ D1（前からの client）
    const dungeon = rawDungeon === undefined ? "d1" : isDungeonId(rawDungeon) ? rawDungeon : null;
    if (!dungeon) return;
    const gate = DUNGEON_ENTRANCES[dungeon];
    if (me.hp <= 0) return this.send(ws, { type: "caveEnter", ok: false, reason: "dead" });
    if (Math.hypot(me.x - gate.x, me.z - gate.z) > gate.enterRange) {
      return this.send(ws, { type: "caveEnter", ok: false, reason: "far" });
    }
    const nearby = this.sim
      .idsNear(gate.x, gate.z, gate.groupRange)
      .map((i) => this.tokens.get(i))
      .filter((t): t is string => !!t);
    const cave = this.caves.pick(token, nearby, Date.now(), dungeon);
    this.send(ws, { type: "caveEnter", ok: true, cave });
    // 退室で記録を保存してから預ける（このあと、この部屋はその記録を書かない）
    this.kick(ws, id, CLOSE_CODE_TO_CAVE, "to the cave");
    this.leases.lend(token, cave);
    console.log(`[WorldRoom] 洞窟に入る id=${id} cave=${cave}`);
  }

  /** 引き継ぎコードを発行して、本人にだけ知らせる（前のコードは使えなくなる） */
  private async issueTransfer(ws: WebSocket, id: string): Promise<void> {
    const token = this.tokens.get(id);
    if (!token) return;
    const code = await this.transfers.issue(token);
    this.send(ws, { type: "transferCode", ok: true, code });
  }

  /** テストのときだけ：更新・再起動をまねる（メモリの中身を捨てて作り直される。接続も切れる） */
  testRestart(): void {
    if (this.env.TEST_HOOKS === "1") this.ctx.abort("test restart");
  }

  // ---- Worker の入口から呼ばれる（Durable Object の RPC） ----

  /** 引き継ぎコードから合言葉を探す（source は接続元。間違えた回数を数える） */
  redeemTransfer(code: unknown, source: string): Promise<TransferResult> {
    return this.transfers.redeem(code, source);
  }

  protected saveProgress(_id: string, token: string, progress: PlayerProgress): void {
    this.store.save(token, progress.toSave());
  }

  protected override sendPrivateUpdates(byId: ReadonlyMap<string, WebSocket>): void {
    for (const { id, ...rest } of this.sim.takeSteleUpdates()) {
      const ws = byId.get(id);
      if (ws) this.send(ws, { type: "steles", ...rest });
    }
    for (const [id, msg] of this.sim.takePoiUpdates()) {
      const ws = byId.get(id);
      if (ws) this.send(ws, msg);
    }
  }

  // ---- 洞窟の部屋から呼ばれる（Durable Object の RPC）。預け先の洞窟からのものだけ受け付ける ----

  /** 洞窟に預けた記録を渡す（その洞窟に預けていなければ null） */
  caveCheckout(token: string, cave: string): PlayerSave | null {
    if (!isSaveToken(token) || this.leases.caveOf(token) !== cave) return null;
    return this.store.load(token);
  }

  /** 洞窟の中で変わった記録を保存する。預け先がもう違えば false（洞窟はその人を出す） */
  caveSave(token: string, cave: string, save: PlayerSave): boolean {
    if (this.leases.caveOf(token) !== cave) return false;
    const clean = migrateSave(save);
    if (clean) this.store.save(token, clean);
    return true;
  }

  /** 洞窟から記録を返してもらう。出口から出たとき（exited）は、次に入るとき入口の前に立つ */
  caveRelease(token: string, cave: string, save: PlayerSave, exited: boolean): boolean {
    if (this.leases.caveOf(token) !== cave) return false;
    const clean = migrateSave(save);
    if (clean) this.store.save(token, clean);
    return this.leases.giveBack(token, cave, exited, Date.now());
  }

  /** 洞窟の中で、引き継ぎコードを発行する（その洞窟に預けていなければ null） */
  async caveIssueTransfer(token: string, cave: string): Promise<string | null> {
    if (!isSaveToken(token) || this.leases.caveOf(token) !== cave) return null;
    return this.transfers.issue(token);
  }

  /** 洞窟から誰もいなくなり、片付けられた（もう後から入れない） */
  caveClosed(cave: string): void {
    this.caves.close(cave);
  }
}
