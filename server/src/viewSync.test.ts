import {
  VIEW_HYSTERESIS_M,
  VIEW_RADIUS_M,
  WorldStateCache,
  type DropSnapshot,
  type EnemySnapshot,
  type HitEvent,
  type PickupEvent,
  type PlayerSnapshot,
} from "@mmorpg/shared";
import { describe, expect, it } from "vitest";
import { createPlayerSim, playerSnapshot } from "./playerSim.js";
import { ClientView, makeFrame } from "./viewSync.js";

const player = (id: string, x: number, z: number, extra: Partial<PlayerSnapshot> = {}): PlayerSnapshot => ({
  ...playerSnapshot(id, createPlayerSim(x, z)),
  ...extra,
});

const enemy = (id: string, x: number, z: number, extra: Partial<EnemySnapshot> = {}): EnemySnapshot => ({
  id,
  kind: "slime",
  level: 1,
  x,
  z,
  facing: 0,
  act: "idle",
  hp: 30,
  maxHp: 30,
  ...extra,
});

const drop = (id: string, x: number, z: number): DropSnapshot => ({ id, item: "slime_jelly", count: 1, x, z });

interface World {
  players: PlayerSnapshot[];
  enemies?: EnemySnapshot[];
  drops?: DropSnapshot[];
  hits?: HitEvent[];
  pickups?: PickupEvent[];
}

let tick = 0;
const frame = (w: World) => makeFrame(++tick, w.players, w.enemies ?? [], w.drops ?? [], w.hits ?? [], w.pickups ?? []);

describe("近くのものだけを送る", () => {
  it("遠くの人・敵・アイテムは送らず、近づくと送り、離れると見えなくなったと知らせる", () => {
    const view = new ClientView();
    const near = VIEW_RADIUS_M - 1;
    const far = VIEW_RADIUS_M + VIEW_HYSTERESIS_M + 1;

    // はじめ：b・敵・アイテムは遠い
    const first = view.build("a", frame({
      players: [player("a", 0, 0), player("b", far, 0)],
      enemies: [enemy("e1", 0, -far)],
      drops: [drop("d1", 0, far)],
    }))!;
    expect(first.full).toBe(true);
    expect(first.players!.map((p) => p.id)).toEqual(["a"]);
    expect(first.enemies).toBeUndefined();
    expect(first.drops).toBeUndefined();

    // 近づくと送られる
    const second = view.build("a", frame({
      players: [player("a", 0, 0), player("b", near, 0)],
      enemies: [enemy("e1", 0, -near)],
      drops: [drop("d1", 0, near)],
    }))!;
    expect(second.full).toBeUndefined();
    expect(second.players!.map((p) => p.id)).toEqual(["b"]);
    expect(second.enemies!.map((e) => e.id)).toEqual(["e1"]);
    expect(second.drops!.map((d) => d.id)).toEqual(["d1"]);

    // 少しだけ外へ出ても（境目の近く）、まだ送り続ける
    const edge = VIEW_RADIUS_M + VIEW_HYSTERESIS_M - 1;
    const third = view.build("a", frame({
      players: [player("a", 0, 0), player("b", edge, 0)],
      enemies: [enemy("e1", 0, -edge)],
      drops: [drop("d1", 0, edge)],
    }))!;
    expect(third.gone).toBeUndefined();
    expect(third.players!.map((p) => p.id)).toEqual(["b"]);

    // はっきり離れると、見えなくなったと知らせる
    const fourth = view.build("a", frame({
      players: [player("a", 0, 0), player("b", far, 0)],
      enemies: [enemy("e1", 0, -far)],
      drops: [drop("d1", 0, far)],
    }))!;
    expect(fourth.gone!.sort()).toEqual(["b", "d1", "e1"]);
    expect(fourth.players).toBeUndefined();
  });

  it("部屋からいなくなった人・倒されて消えたアイテムも、見えなくなったと知らせる", () => {
    const view = new ClientView();
    view.build("a", frame({ players: [player("a", 0, 0), player("b", 5, 0)], drops: [drop("d1", 1, 1)] }));
    const msg = view.build("a", frame({ players: [player("a", 0, 0)] }))!;
    expect(msg.gone!.sort()).toEqual(["b", "d1"]);
  });

  it("当たった攻撃と拾ったアイテムは、見えている相手のものだけを送る", () => {
    const view = new ClientView();
    const far = VIEW_RADIUS_M * 2;
    const msg = view.build("a", frame({
      players: [player("a", 0, 0), player("b", 3, 0), player("c", far, 0)],
      enemies: [enemy("near", 2, 0), enemy("far", far, 1)],
      hits: [
        { attackerId: "b", targetId: "near", damage: 5, hp: 25 },
        { attackerId: "c", targetId: "far", damage: 5, hp: 25 },
        { attackerId: "far", targetId: "c", damage: 5, hp: 95 },
      ],
      pickups: [
        { playerId: "a", item: "slime_jelly", count: 1 },
        { playerId: "c", item: "slime_jelly", count: 1 },
      ],
    }))!;
    expect(msg.hits!.map((h) => h.targetId)).toEqual(["near"]);
    expect(msg.pickups!.map((p) => p.playerId)).toEqual(["a"]);
  });
});

describe("変わったところだけを送る", () => {
  it("何も変わらなければ送らず、変わった値だけを送る", () => {
    const view = new ClientView();
    const w = (ax: number, bx: number, hp: number): World => ({
      players: [player("a", ax, 0), player("b", bx, 0)],
      enemies: [enemy("e1", 10, 10, { hp })],
    });
    view.build("a", frame(w(0, 5, 30)));
    expect(view.build("a", frame(w(0, 5, 30)))).toBeNull();
    const msg = view.build("a", frame(w(0, 6, 20)))!;
    expect(msg.players).toEqual([{ id: "b", x: 6 }]);
    expect(msg.enemies).toEqual([{ id: "e1", hp: 20 }]);
  });

  it("ほかの人には見た目に使う値だけを丸めて送り、自分には全部を丸めずに送る", () => {
    const view = new ClientView();
    const msg = view.build("a", frame({ players: [player("a", 1.23456, 0), player("b", 2.34567, 0, { facing: 1.23456 })] }))!;
    const self = msg.players!.find((p) => p.id === "a")!;
    const other = msg.players!.find((p) => p.id === "b")!;
    expect(self.x).toBe(1.23456);
    expect(self.lastSeq).toBe(0);
    expect(self.mp).toBeDefined();
    expect(other.x).toBe(2.35);
    expect(other.facing).toBe(1.23);
    expect(other.mp).toBeUndefined();
    expect(other.lastSeq).toBeUndefined();
    // 丸めると同じ値になる小さな動きは送らない
    expect(view.build("a", frame({ players: [player("a", 1.23456, 0), player("b", 2.34801, 0, { facing: 1.23456 })] }))).toBeNull();
  });

  it("client で差分を重ねると、近くの今の状態に組み立て直せる", () => {
    const view = new ClientView();
    const cache = new WorldStateCache();
    const far = VIEW_RADIUS_M * 2;
    const worlds: World[] = [
      { players: [player("a", 0, 0), player("b", 5, 0)], enemies: [enemy("e1", 3, 3), enemy("e2", far, 0)] },
      { players: [player("a", 1, 0), player("b", 5, 2, { hp: 50 })], enemies: [enemy("e1", 4, 3, { act: "move" }), enemy("e2", 10, 0)] },
      { players: [player("a", 1, 0)], enemies: [enemy("e1", 4, 3, { hp: 0 }), enemy("e2", far, 0)], drops: [drop("d1", 4, 3)] },
    ];
    for (const w of worlds) {
      const msg = view.build("a", frame(w));
      const state = msg ? cache.apply(msg) : null;
      expect(state).not.toBeNull();
      // 近くのものは、送った元と同じ値（ほかの人は見た目の値だけ）になっている
      expect([...state!.players.keys()].sort()).toEqual(w.players.map((p) => p.id).sort());
      expect(state!.players.get("a")).toEqual(w.players[0]);
      expect(state!.enemies).toEqual(w.enemies!.filter((e) => e.x < VIEW_RADIUS_M));
      expect(state!.drops).toEqual(w.drops ?? []);
    }
    const b = cache.players.get("b");
    expect(b).toBeUndefined();
  });

  it("新しく作り直した接続には、はじめから全部を送り直す", () => {
    const w: World = { players: [player("a", 0, 0)], enemies: [enemy("e1", 1, 1)] };
    const view = new ClientView();
    view.build("a", frame(w));
    const again = new ClientView().build("a", frame(w))!;
    expect(again.full).toBe(true);
    expect(again.enemies).toEqual(w.enemies);
  });
});
