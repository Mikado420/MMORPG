import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { DropSnapshot, ItemId } from "@mmorpg/shared";
import { buildDropTemplates } from "./dropMeshes";
import { DROP_LOOK } from "./sceneConfig";
import type { Terrain } from "./terrain/terrain";

interface DropEntry {
  snap: DropSnapshot;
  mesh: InstancedMesh;
  /** 出てからの時間（秒。落ちてくる動きと、揺れに使う） */
  age: number;
}

/**
 * 地面に落ちているアイテムの表示。拾われると（server の状態から消えると）消える。
 * 目立つように少し光らせ、浮かんでくるくる回す
 */
export class DropView {
  private drops = new Map<string, DropEntry>();
  private templates: Record<ItemId, Mesh>;

  constructor(
    scene: Scene,
    private terrain: Terrain,
  ) {
    this.templates = buildDropTemplates(scene);
  }

  /** server から状態が届いたら呼ぶ */
  onState(drops: readonly DropSnapshot[]): void {
    const seen = new Set<string>();
    for (const snap of drops) {
      seen.add(snap.id);
      const d = this.drops.get(snap.id);
      if (d) {
        d.snap = snap;
        continue;
      }
      const mesh = this.templates[snap.item].createInstance(`drop-${snap.id}`);
      mesh.isPickable = false;
      this.drops.set(snap.id, { snap, mesh, age: 0 });
    }
    for (const [id, d] of this.drops) {
      if (!seen.has(id)) {
        d.mesh.dispose();
        this.drops.delete(id);
      }
    }
  }

  /** 毎フレーム呼ぶ */
  update(dt: number): void {
    for (const d of this.drops.values()) {
      d.age += dt;
      const { x, z } = d.snap;
      // はじめの少しの間は、上から落ちてくる
      const fall = Math.max(0, 1 - d.age / 0.4);
      const y = this.terrain.standHeight(x, z) + DROP_LOOK.height + Math.sin(d.age * 3) * DROP_LOOK.bob + fall * fall * 1.5;
      d.mesh.position.set(x, y, z);
      d.mesh.rotation.y = d.age * DROP_LOOK.spin;
    }
  }

  /** 全部消す（切断したとき） */
  clear(): void {
    for (const d of this.drops.values()) d.mesh.dispose();
    this.drops.clear();
  }
}
