import { schema, t, type SchemaType } from "@colyseus/schema";

/**
 * 1人ぶんの状態。client へ配られる（形は shared の PlayerStateView と同じ）。
 * client の予測と同じ結果になるよう、小数は float64 で送る
 */
export const PlayerState = schema(
  {
    x: t.float64(),
    z: t.float64(),
    facing: t.float64(),
    dodgeTimeLeft: t.float64(),
    dodgeCooldownLeft: t.float64(),
    dodgeDirX: t.float64(),
    dodgeDirZ: t.float64(),
    lastSeq: t.uint32(),
  },
  "PlayerState",
);
export type PlayerState = SchemaType<typeof PlayerState>;

/** ルーム全体の状態。キーは sessionId */
export const WorldState = schema(
  {
    players: t.map(PlayerState),
  },
  "WorldState",
);
export type WorldState = SchemaType<typeof WorldState>;
