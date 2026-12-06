import { sanitizeName, type EquipSlot, type ServerMessage } from "@mmorpg/shared";
import type { WorldSim } from "./worldSim";

/** 届いたメッセージ（形は確かめていない） */
type RawMessage = { type?: unknown; [key: string]: unknown } | null;

/**
 * 入室している人から届いた、遊びのメッセージ（入力・装備・鍛冶・石碑での移動・名前）を部屋の計算に渡す。
 * 結果を本人に返すものは reply で送る
 */
export function routeMessage(sim: WorldSim, id: string, msg: RawMessage, reply: (m: ServerMessage) => void): void {
  switch (msg?.type) {
    case "input":
      sim.receiveInputs(id, msg.inputs);
      return;
    case "equip":
      sim.equip(id, msg.index);
      return;
    case "unequip":
      sim.unequip(id, msg.slot);
      return;
    case "enhance": {
      const out = sim.enhance(id, msg.slot);
      if (out) reply({ type: "enhanceResult", slot: msg.slot as EquipSlot, ...out });
      return;
    }
    case "craftStart": {
      const out = sim.craftStart(id, msg.recipe, msg.count);
      if (out) reply({ type: "craftStarted", ...out });
      return;
    }
    case "craftFinish": {
      const out = sim.craftFinish(id, msg.scores);
      if (out) reply({ type: "craftResult", ...out });
      return;
    }
    case "warp": {
      const out = sim.warp(id, msg.to);
      if (out) reply({ type: "warpResult", ...out });
      return;
    }
    case "rename": {
      const name = sanitizeName(msg.name);
      if (name) sim.rename(id, name);
      return;
    }
  }
}
