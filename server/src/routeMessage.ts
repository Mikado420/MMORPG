import { sanitizeName, type EquipSlot, type ServerMessage } from "@mmorpg/shared";
import type { RawMessage } from "./gameRoom";
import type { RoomSim } from "./roomSim";
import type { WorldSim } from "./worldSim";

/**
 * 外の大陸と洞窟のどちらでも受け付ける、遊びのメッセージ（入力・装備・名前）を部屋の計算に渡す。
 * 受け付けたら true
 */
export function routeCommon(sim: RoomSim, id: string, msg: RawMessage, reply: (m: ServerMessage) => void): boolean {
  switch (msg?.type) {
    case "input":
      sim.receiveInputs(id, msg.inputs);
      return true;
    case "equip":
      sim.equip(id, msg.index);
      return true;
    case "unequip":
      sim.unequip(id, msg.slot);
      return true;
    case "struggle":
      sim.struggle(id);
      return true;
    case "useItem":
      sim.useItem(id, msg.item);
      return true;
    case "skillUp": {
      const out = sim.skillUp(id, msg.id);
      if (out) reply({ type: "skillResult", ...out });
      return true;
    }
    case "skillSlot": {
      const out = sim.skillSlot(id, msg.slot, msg.id);
      if (out) reply({ type: "skillResult", ...out });
      return true;
    }
    case "statAlloc": {
      const out = sim.statAlloc(id, msg.add);
      if (out) reply({ type: "statResult", ...out });
      return true;
    }
    case "rename": {
      const name = sanitizeName(msg.name);
      if (name) sim.rename(id, name);
      return true;
    }
  }
  return false;
}

/**
 * 外の大陸の部屋に届いた、遊びのメッセージ（共通のものに加えて、強化・鍛冶・石碑での移動）を部屋の計算に渡す。
 * 結果を本人に返すものは reply で送る
 */
export function routeMessage(sim: WorldSim, id: string, msg: RawMessage, reply: (m: ServerMessage) => void): void {
  if (routeCommon(sim, id, msg, reply)) return;
  switch (msg?.type) {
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
    case "cookStart": {
      const out = sim.cookStart(id, msg.recipe, msg.count);
      if (out) reply({ type: "cookStarted", ...out });
      return;
    }
    case "cookFinish": {
      const out = sim.cookFinish(id, msg.scores);
      if (out) reply({ type: "cookResult", ...out });
      return;
    }
    case "brewStart": {
      const out = sim.brewStart(id, msg.recipe, msg.count);
      if (out) reply({ type: "brewStarted", ...out });
      return;
    }
    case "brewFinish": {
      const out = sim.brewFinish(id, msg.scores);
      if (out) reply({ type: "brewResult", ...out });
      return;
    }
    case "skillReset": {
      const out = sim.skillReset(id);
      if (out) reply({ type: "skillResult", ...out });
      return;
    }
    case "statReset": {
      const out = sim.statReset(id);
      if (out) reply({ type: "statResult", ...out });
      return;
    }
    case "changeJob": {
      const out = sim.changeJob(id, msg.job);
      if (out) reply({ type: "jobResult", ...out });
      return;
    }
    case "poiUse": {
      const out = sim.poiUse(id, msg.poi);
      if (!out) return;
      if ("started" in out) reply({ type: "poiStarted", ...out.started });
      else reply({ type: "poiResult", ...out.result });
      return;
    }
    case "poiFinish": {
      const out = sim.poiFinish(id);
      if (out) reply({ type: "poiResult", ...out });
      return;
    }
    case "shardPick":
      reply(sim.shardPick(id, msg.shard));
      return;
    case "shardClaim":
      reply(sim.shardClaim(id));
      return;
    case "shopBuy":
    case "shopSell": {
      const r = sim.shop(id, msg.type === "shopBuy" ? "buy" : "sell", msg.item, msg.count);
      if (r) reply({ type: "shopResult", shop: r.shop, ...r.out });
      return;
    }
    case "warp": {
      const out = sim.warp(id, msg.to);
      if (out) reply({ type: "warpResult", ...out });
      return;
    }
  }
}
