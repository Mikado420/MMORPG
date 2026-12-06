import { schema, t, type SchemaType } from "@colyseus/schema";

/** 1人ぶんの状態。client へ配られる（形は shared の PlayerStateView と同じ） */
export const PlayerState = schema(
  {
    x: t.float32(),
    z: t.float32(),
    facing: t.float32(),
    dodgeTimeLeft: t.float32(),
    dodgeCooldownLeft: t.float32(),
    dodgeDirX: t.float32(),
    dodgeDirZ: t.float32(),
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
