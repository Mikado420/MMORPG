import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { CombatOverlay } from "./combatOverlay";
import { COMBAT_UI } from "./sceneConfig";

/** 名前の表示1つ */
interface Tag {
  el: HTMLDivElement;
  text: string;
  frame: number;
}

/**
 * プレイヤーの頭の上の名前（自分とほかの人）。HTML で描き、CombatOverlay の位置合わせを使う。
 * 毎フレーム、出したい人の数だけ show を呼ぶ。呼ばれなくなった名前は消す
 */
export class NameTags {
  private root: HTMLDivElement;
  private tags = new Map<string, Tag>();
  private frame = 0;
  private head = new Vector3();

  constructor(private overlay: CombatOverlay) {
    this.root = document.createElement("div");
    this.root.id = "name-tags";
    document.body.appendChild(this.root);
  }

  /** フレームの最初に呼ぶ（overlay.begin() のあと） */
  begin(): void {
    this.frame++;
  }

  /** foot（足元の位置）の上に名前を出す。self は自分の名前（色を変える）。extraClass は NPC・建物の名前の色分け用。camera から遠ければ出さない */
  show(id: string, foot: Vector3, name: string, self: boolean, camera: Vector3, extraClass = ""): void {
    let tag = this.tags.get(id);
    if (!tag) {
      const el = document.createElement("div");
      el.className = ["name-tag", self ? "self" : "", extraClass].filter(Boolean).join(" ");
      this.root.appendChild(el);
      tag = { el, text: "", frame: 0 };
      this.tags.set(id, tag);
    }
    tag.frame = this.frame;
    if (tag.text !== name) {
      tag.text = name;
      tag.el.textContent = name;
    }
    this.head.set(foot.x, foot.y + COMBAT_UI.nameTagHeight, foot.z);
    const far = Vector3.Distance(camera, this.head) > COMBAT_UI.nameTagDistance;
    const p = far ? null : this.overlay.toScreen(this.head);
    if (!p) {
      tag.el.style.display = "none";
      return;
    }
    tag.el.style.display = "";
    tag.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
  }

  /** フレームの最後に呼ぶ（いなくなった人の名前を消す） */
  end(): void {
    for (const [id, tag] of this.tags) {
      if (tag.frame !== this.frame) {
        tag.el.remove();
        this.tags.delete(id);
      }
    }
  }
}
