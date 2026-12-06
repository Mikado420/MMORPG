import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { WORLD_ROOM_NAME } from "@mmorpg/shared";
import { WorldRoom } from "./rooms/WorldRoom.js";

/** ゲームサーバーを作る（起動は listen で行う。テストからも使う） */
export function createGameServer(): Server {
  const server = new Server({
    transport: new WebSocketTransport(),
    // テストで何度も作り直すため、終了時の処理（プロセスの終了）は自前で行う
    gracefullyShutdown: false,
  });
  server.define(WORLD_ROOM_NAME, WorldRoom);
  return server;
}
