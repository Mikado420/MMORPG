import { Room, type Client } from "@colyseus/core";
import {
  INPUT_BURST,
  MAX_MESSAGES_PER_SECOND,
  MAX_QUEUED_INPUTS,
  MSG_INPUT,
  SIM_DT,
  SIM_TICK_RATE,
  SPAWN_RADIUS,
  STATE_PATCH_INTERVAL_MS,
  WORLD_ROOM_MAX_CLIENTS,
  createMoveState,
  sanitizeMoveInput,
  stepMovement,
  type MoveInput,
  type MoveState,
} from "@mmorpg/shared";
import { PlayerState, WorldState } from "./schema.js";

/** 配らない、server だけが持つ1人ぶんの情報 */
interface PlayerSim {
  move: MoveState;
  /** まだ処理していない入力 */
  queue: Array<MoveInput & { seq: number }>;
  /** 最後に受け取った入力の seq（古い・重複した入力を捨てるため） */
  lastReceivedSeq: number;
  /** 処理してよい入力の数。時間とともに増える（速く動きすぎるのを防ぐ） */
  tokens: number;
}

/**
 * 第1大陸のルーム。
 * client から入力を受け取り、server で移動を計算して全員の位置を配る。
 */
export class WorldRoom extends Room<{ state: WorldState }> {
  override maxClients = WORLD_ROOM_MAX_CLIENTS;
  override maxMessagesPerSecond = MAX_MESSAGES_PER_SECOND;
  private sims = new Map<string, PlayerSim>();

  override onCreate(): void {
    this.setState(new WorldState());
    this.patchRate = STATE_PATCH_INTERVAL_MS;

    this.onMessage(MSG_INPUT, (client, raw: unknown) => this.receiveInput(client, raw));
    this.setSimulationInterval((deltaMs) => this.tick(deltaMs), 1000 / SIM_TICK_RATE);
    console.log(`[WorldRoom] 作成 roomId=${this.roomId}`);
  }

  override onJoin(client: Client): void {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.random() * SPAWN_RADIUS;
    const move = createMoveState(Math.cos(angle) * r, Math.sin(angle) * r);
    this.sims.set(client.sessionId, { move, queue: [], lastReceivedSeq: 0, tokens: INPUT_BURST });

    const player = new PlayerState();
    writeMove(player, move);
    player.lastSeq = 0;
    this.state.players.set(client.sessionId, player);
    console.log(`[WorldRoom] 入室 sessionId=${client.sessionId} 人数=${this.clients.length}`);
  }

  override onLeave(client: Client): void {
    this.sims.delete(client.sessionId);
    this.state.players.delete(client.sessionId);
    console.log(`[WorldRoom] 退室 sessionId=${client.sessionId}`);
  }

  override onDispose(): void {
    console.log(`[WorldRoom] 破棄 roomId=${this.roomId}`);
  }

  private receiveInput(client: Client, raw: unknown): void {
    const sim = this.sims.get(client.sessionId);
    if (!sim) return;
    const seq = (raw as { seq?: unknown } | null)?.seq;
    if (typeof seq !== "number" || !Number.isInteger(seq) || seq <= sim.lastReceivedSeq) return;
    const input = sanitizeMoveInput(raw);
    if (!input) return;

    sim.lastReceivedSeq = seq;
    sim.queue.push({ ...input, seq });
    // ためすぎたら古いものから捨てる（client はあとで正しい位置に直される）
    if (sim.queue.length > MAX_QUEUED_INPUTS) {
      sim.queue.splice(0, sim.queue.length - MAX_QUEUED_INPUTS);
    }
  }

  /** 決まった間隔で呼ばれ、たまった入力を処理する */
  private tick(deltaMs: number): void {
    const gained = (deltaMs / 1000) * SIM_TICK_RATE;
    for (const [sessionId, sim] of this.sims) {
      sim.tokens = Math.min(INPUT_BURST, sim.tokens + gained);
      let lastSeq = -1;
      while (sim.tokens >= 1 && sim.queue.length > 0) {
        const input = sim.queue.shift()!;
        stepMovement(sim.move, input, SIM_DT);
        sim.tokens -= 1;
        lastSeq = input.seq;
      }
      if (lastSeq < 0) continue;

      const player = this.state.players.get(sessionId);
      if (!player) continue;
      writeMove(player, sim.move);
      player.lastSeq = lastSeq;
    }
  }
}

/** 計算結果を配る状態に書き写す（変わった値だけ書く） */
function writeMove(player: PlayerState, m: MoveState): void {
  if (player.x !== m.x) player.x = m.x;
  if (player.z !== m.z) player.z = m.z;
  if (player.facing !== m.facing) player.facing = m.facing;
  if (player.dodgeTimeLeft !== m.dodgeTimeLeft) player.dodgeTimeLeft = m.dodgeTimeLeft;
  if (player.dodgeCooldownLeft !== m.dodgeCooldownLeft) player.dodgeCooldownLeft = m.dodgeCooldownLeft;
  if (player.dodgeDirX !== m.dodgeDirX) player.dodgeDirX = m.dodgeDirX;
  if (player.dodgeDirZ !== m.dodgeDirZ) player.dodgeDirZ = m.dodgeDirZ;
}
