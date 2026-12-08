import { isItemId } from "@mmorpg/shared";
import type { RoomSim } from "./roomSim";

/**
 * テストのときだけ受け付ける操作（場所を移す・アイテムを足す・HP を変える・近くの敵を倒す）。
 * wrangler.jsonc には書かず、テストの起動のときだけ TEST_HOOKS を "1" にする（公開している server では使えない）
 */
export function testHook(sim: RoomSim, id: string, msg: Record<string, unknown>): void {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  if (msg.op === "teleport") sim.teleport(id, num(msg.x), num(msg.z));
  if (msg.op === "item" && isItemId(msg.item)) sim.giveItem(id, msg.item, Math.max(1, num(msg.count)));
  if (msg.op === "gold") sim.giveGold(id, Math.max(1, num(msg.amount)));
  if (msg.op === "hp") sim.setHp(id, num(msg.hp));
  if (msg.op === "skills") sim.progressOf(id)?.learnLegacySkillsForTest();
  if (msg.op === "exp") sim.progressOf(id)?.gainExp(Math.max(1, num(msg.amount)));
  if (msg.op === "kill") {
    const me = sim.stateOf(id);
    if (!me) return;
    // ratio を付けると、最大 HP のその割合だけ減らす（激昂を見るときなど）
    const range = num(msg.range);
    const ratio = num(msg.ratio);
    for (const e of sim.enemies.all()) {
      if (Math.hypot(e.x - me.x, e.z - me.z) > range) continue;
      sim.enemies.damage(e, ratio > 0 ? Math.ceil(e.stats.maxHp * ratio) : e.hp, id);
    }
  }
}
