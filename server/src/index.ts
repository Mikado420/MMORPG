import { SERVER_PORT } from "@mmorpg/shared";
import { createGameServer } from "./app.js";

// 公開先（Render など）では環境変数 PORT が渡される
const port = Number(process.env.PORT ?? SERVER_PORT);

const server = createGameServer();
await server.listen(port);
console.log(`[server] 起動しました ws://localhost:${port}`);

// Render などは終了するときに SIGTERM を送る。部屋を片付けてから終わる
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    void server.gracefullyShutdown(true);
  });
}
