import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { SERVER_PORT, WORLD_ROOM_NAME } from "@mmorpg/shared";
import { WorldRoom } from "./rooms/WorldRoom.js";

// 公開先（Render など）では環境変数 PORT が渡される
const port = Number(process.env.PORT ?? SERVER_PORT);

const server = new Server({
  transport: new WebSocketTransport(),
});

server.define(WORLD_ROOM_NAME, WorldRoom);

await server.listen(port);
console.log(`[server] 起動しました ws://localhost:${port}`);
