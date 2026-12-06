import type { CaveRoom } from "./CaveRoom";
import type { WorldRoom } from "./WorldRoom";

/** wrangler.jsonc で結びつけたもの */
export interface RoomEnv {
  /** 第1大陸の部屋（1つだけ） */
  WORLD_ROOM: DurableObjectNamespace<WorldRoom>;
  /** 洞窟の部屋（入った人たちごとに1つ） */
  CAVE_ROOM: DurableObjectNamespace<CaveRoom>;
  /** テストのときだけ "1"（テスト用のメッセージを受け付ける。公開している server では使わない） */
  TEST_HOOKS?: string;
}
