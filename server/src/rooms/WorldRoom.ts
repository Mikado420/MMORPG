import { Room, type Client } from "@colyseus/core";
import { WORLD_ROOM_MAX_CLIENTS } from "@mmorpg/shared";

/**
 * 第1大陸のルーム。
 * M0 では中身は空。位置の同期は M2 で追加する。
 */
export class WorldRoom extends Room {
  override maxClients = WORLD_ROOM_MAX_CLIENTS;

  override onCreate(): void {
    console.log(`[WorldRoom] 作成 roomId=${this.roomId}`);
  }

  override onJoin(client: Client): void {
    console.log(`[WorldRoom] 入室 sessionId=${client.sessionId}`);
  }

  override onLeave(client: Client): void {
    console.log(`[WorldRoom] 退室 sessionId=${client.sessionId}`);
  }

  override onDispose(): void {
    console.log(`[WorldRoom] 破棄 roomId=${this.roomId}`);
  }
}
