import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { FOREST_NPCS, LAKE_NPCS, NPCS, NPC_CONFIG, PLAZA_X, PLAZA_Z, npcSpot, pickByQuality, type NpcDef, type ShopId } from "@mmorpg/shared";
import type { NameTags } from "../nameTags";
import { lerpAngle } from "../playerMesh";
import type { Terrain } from "../terrain/terrain";
import type { TownLabel } from "./buildingMesh";
import { CharAnimator } from "../character/charAnim";
import type { CharModel } from "../character/charModel";
import { createNpcModel } from "./npcMesh";
import { BrewUi } from "./brewUi";
import { CookUi } from "./cookUi";
import { CraftUi } from "./craftUi";
import { EnhanceUi } from "./enhanceUi";
import { JobUi } from "./jobUi";
import { TalkUi } from "./talkUi";

/** NPC 1人ぶんの動き（見た目だけ。サーバーでは動かさない） */
interface Npc {
  def: NpcDef;
  model: CharModel;
  anim: CharAnimator;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  /** 止まっている残り時間（秒）。0 なら歩いている */
  pause: number;
  moving: boolean;
}

/** 話しかけると店が開く役割と、その店 */
const SHOP_OF: Partial<Record<NpcDef["role"], ShopId>> = { merchant: "market", fisher: "tackle", herbalist: "herbalist" };

/** 町・村の人たち（王都・湖畔の村・森の村）：表示、まわりの散歩、名前、話しかけ */
export class NpcView {
  private npcs: Npc[] = [];
  private foot = new Vector3();
  private talking: Npc | null = null;
  private line = 0;
  private ui = new TalkUi();
  /** 鍛冶屋の親方に話しかけると開く、装備の強化の画面 */
  readonly enhance = new EnhanceUi();
  /** 同じ親方の、装備を作る（鍛冶のミニゲーム）の画面。強化の画面と切り替える */
  readonly craft = new CraftUi();
  /** 調理場の料理人に話しかけると開く、料理を作る画面 */
  readonly cook = new CookUi();
  /** 調合室の調合師（王都・森の村）に話しかけると開く、薬を作る画面 */
  readonly brew = new BrewUi();
  /** 市場の商人・釣り具屋・薬草屋に話しかけたとき呼ばれる（店の画面を開く） */
  onShop: (shop: ShopId) => void = () => {};
  /** 転職所の神官に話しかけると開く、転職の画面 */
  readonly job = new JobUi();
  /** 話しかけはじめたとき呼ばれる（船頭なら、舟で渡るボタンを出す） */
  onTalkTo: (role: NpcDef["role"]) => void = () => {};
  /** 話しかけたときの言葉（王都の港の船頭は、守護神を倒した記録で変わる） */
  linesFor: (def: NpcDef) => readonly string[] = (def) => def.lines;

  constructor(scene: Scene, private terrain: Terrain, private labels: TownLabel[], quality: number) {
    for (const def of [...pickByQuality(NPCS, quality), ...pickByQuality(LAKE_NPCS, quality), ...pickByQuality(FOREST_NPCS, quality)]) {
      const { x, z } = npcSpot(def);
      const ox = def.origin?.x ?? PLAZA_X;
      const oz = def.origin?.z ?? PLAZA_Z;
      const model = createNpcModel(scene, def);
      // 広場・村の中心を向いて立つ（船頭は桟橋の先＝湖のほうを背に、陸を向く）
      const yaw = def.yaw ?? Math.atan2(ox - x, oz - z);
      const npc: Npc = { def, model, anim: new CharAnimator(model), homeX: x, homeZ: z, x, z, yaw, targetX: x, targetZ: z, pause: Math.random() * NPC_CONFIG.pauseMax, moving: false };
      model.root.position.set(x, terrain.standHeight(x, z) + model.halfHeight, z);
      model.root.rotation.y = npc.yaw;
      this.npcs.push(npc);
    }
    this.ui.onTalk = () => this.talk();
    this.enhance.onSwitch = () => {
      this.enhance.hide();
      this.craft.show();
    };
    this.craft.onSwitch = () => {
      this.craft.hide();
      this.enhance.show();
    };
  }

  /** 位置と一番近い NPC を決める（距離の二乗）。話せる距離にいなければ null */
  private nearest(px: number, pz: number): Npc | null {
    let best: Npc | null = null;
    let bestD = NPC_CONFIG.talkRange ** 2;
    for (const n of this.npcs) {
      const d = (n.x - px) ** 2 + (n.z - pz) ** 2;
      if (d <= bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }

  /** 強化・転職の画面を開いている相手（離れたら閉じる） */
  private enhanceNpc: Npc | null = null;
  private px = 0;
  private pz = 0;

  /** 話しかける（ボタン・E キー）。話し中なら次の言葉へ、最後なら閉じる */
  private talk(): void {
    if (this.talking) {
      this.line++;
      if (this.line >= this.linesFor(this.talking.def).length) this.close();
      else this.showLine();
      return;
    }
    const n = this.nearest(this.px, this.pz);
    if (!n) return;
    this.talking = n;
    this.line = 0;
    this.showLine();
    this.onTalkTo(n.def.role);
    if (n.def.role === "smith") {
      this.enhanceNpc = n;
      this.job.hide();
      this.craft.hide();
      this.enhance.show();
    } else if (n.def.role === "cook") {
      this.enhanceNpc = n;
      this.cook.show();
    } else if (n.def.role === "alchemist") {
      this.enhanceNpc = n;
      this.brew.show();
    } else if (SHOP_OF[n.def.role]) {
      this.onShop(SHOP_OF[n.def.role]!);
    } else if (n.def.role === "priest") {
      this.enhanceNpc = n;
      this.enhance.hide();
      this.craft.hide();
      this.job.show();
    }
  }

  private showLine(): void {
    const n = this.talking;
    if (!n) return;
    const lines = this.linesFor(n.def);
    this.ui.showLine(n.def.name, lines[this.line] ?? "", this.line + 1 < lines.length);
  }

  private close(): void {
    this.talking = null;
    this.ui.hide();
  }

  /** 毎フレーム呼ぶ。player は自分の位置 */
  update(dt: number, player: Vector3): void {
    this.px = player.x;
    this.pz = player.z;
    if (this.talking && (this.talking.x - player.x) ** 2 + (this.talking.z - player.z) ** 2 > NPC_CONFIG.closeRange ** 2) this.close();
    const e = this.enhanceNpc;
    if (e && (e.x - player.x) ** 2 + (e.z - player.z) ** 2 > NPC_CONFIG.closeRange ** 2) {
      this.enhance.hide();
      this.craft.hide();
      this.cook.hide();
      this.brew.hide();
      this.job.hide();
      this.enhanceNpc = null;
    }
    for (const n of this.npcs) this.step(n, dt, n === this.talking || n === e ? player : null);
    if (!this.talking) this.ui.setPrompt(this.nearest(player.x, player.z)?.def.name ?? null);
  }

  private step(n: Npc, dt: number, facing: Vector3 | null): void {
    let want = n.yaw;
    if (facing) {
      // 話している間は立ち止まって、相手のほうを向く
      want = Math.atan2(facing.x - n.x, facing.z - n.z);
      n.moving = false;
    } else if (n.def.wander > 0) {
      if (n.pause > 0) {
        n.pause -= dt;
        n.moving = false;
        if (n.pause <= 0) this.pickTarget(n);
      } else {
        const dx = n.targetX - n.x;
        const dz = n.targetZ - n.z;
        const dist = Math.hypot(dx, dz);
        const stepLen = NPC_CONFIG.walkSpeed * dt;
        if (dist <= stepLen) {
          n.x = n.targetX;
          n.z = n.targetZ;
          n.pause = NPC_CONFIG.pauseMin + Math.random() * (NPC_CONFIG.pauseMax - NPC_CONFIG.pauseMin);
          n.moving = false;
        } else {
          n.x += (dx / dist) * stepLen;
          n.z += (dz / dist) * stepLen;
          want = Math.atan2(dx, dz);
          n.moving = true;
        }
      }
    }
    n.yaw = lerpAngle(n.yaw, want, Math.min(1, dt * 8));
    const root = n.model.root;
    root.position.set(n.x, this.terrain.standHeight(n.x, n.z) + n.model.halfHeight, n.z);
    root.rotation.y = n.yaw;
    n.anim.update(dt, { speed: n.moving ? NPC_CONFIG.walkSpeed : 0, dashing: false, dodging: false, down: false });
  }

  /** 家の近くのランダムな点へ向かう（広場の外へ出すぎない）。建物の中や、途中で建物を通り抜ける点は選ばない */
  private pickTarget(n: Npc): void {
    for (let k = 0; k < 6; k++) {
      const r = n.def.wander * Math.sqrt(Math.random());
      const t = Math.random() * Math.PI * 2;
      const x = n.homeX + Math.cos(t) * r;
      const z = n.homeZ + Math.sin(t) * r;
      const clear = [0.25, 0.5, 0.75, 1].every((f) => this.terrain.walkable(n.x + (x - n.x) * f, n.z + (z - n.z) * f));
      if (!clear) continue;
      n.targetX = x;
      n.targetZ = z;
      return;
    }
    n.targetX = n.x;
    n.targetZ = n.z;
  }

  /** 頭の上の名前を出す（近い NPC と近い建物）。nameTags.begin() と end() のあいだで呼ぶ */
  showNames(nameTags: NameTags, camera: Vector3): void {
    for (const n of this.npcs) {
      if ((n.x - this.px) ** 2 + (n.z - this.pz) ** 2 > NPC_CONFIG.nameRange ** 2) continue;
      this.foot.set(n.x, n.model.root.position.y - n.model.halfHeight, n.z);
      nameTags.show(`npc:${n.def.id}`, this.foot, n.def.name, false, camera, "npc");
    }
    for (const l of this.labels) {
      if ((l.x - this.px) ** 2 + (l.z - this.pz) ** 2 > NPC_CONFIG.buildingNameRange ** 2) continue;
      this.foot.set(l.x, l.y, l.z);
      nameTags.show(`place:${l.id}`, this.foot, l.name, false, camera, "place");
    }
  }
}
