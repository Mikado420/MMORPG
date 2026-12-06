import { isItemId } from "@mmorpg/shared";
import type { RoomSim } from "./roomSim";

/**
 * テストのときだけ受け付ける操作（場所を移す・アイテムを足す・HP を変える）。
 * wrangler.jsonc には書かず、テストの起動のときだけ TEST_HOOKS を "1" にする（公開している server では使えない）
 */
export function testHook(sim: RoomSim, id: string, msg: Record<string, unknown>): void {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  if (msg.op === "teleport") sim.teleport(id, num(msg.x), num(msg.z));
  if (msg.op === "item" && isItemId(msg.item)) sim.giveItem(id, msg.item, Math.max(1, num(msg.count)));
  if (msg.op === "hp") sim.setHp(id, num(msg.hp));
}
