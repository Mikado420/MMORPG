import { describe, expect, it } from "vitest";
import { SERVER_PORT, WORLD_ROOM_MAX_CLIENTS, WORLD_ROOM_NAME } from "./index.js";

describe("shared の定数", () => {
  it("ポートは有効な範囲にある", () => {
    expect(SERVER_PORT).toBeGreaterThan(1024);
    expect(SERVER_PORT).toBeLessThan(65536);
  });

  it("ルーム名と最大人数が決まっている", () => {
    expect(WORLD_ROOM_NAME.length).toBeGreaterThan(0);
    expect(WORLD_ROOM_MAX_CLIENTS).toBeGreaterThan(1);
  });
});
