import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { bakeTemplate, paint } from "../modelKit";

/**
 * 建物や人の部品を、色つきで並べていく道具。最後に1つのメッシュにまとめる（描く回数を減らすため）。
 * 位置は、全体の足元の中心が原点、前が +z
 */
export class Parts {
  private list: Mesh[] = [];
  private n = 0;
  /** これから足す部品の高さをずらす量（人の部品を、関節を原点にして並べるときに使う） */
  offsetY = 0;

  constructor(private scene: Scene) {}

  private add(m: Mesh, color: string, x: number, y: number, z: number): Mesh {
    paint(m, color);
    m.position.set(x, y + this.offsetY, z);
    this.list.push(m);
    return m;
  }

  /** 直方体。y は中心の高さ */
  box(color: string, w: number, h: number, d: number, x: number, y: number, z: number, rotY = 0, rotZ = 0): Mesh {
    const m = this.add(CreateBox(`p${this.n++}`, { width: w, height: h, depth: d }, this.scene), color, x, y, z);
    m.rotation.y = rotY;
    m.rotation.z = rotZ;
    return m;
  }

  /** 円柱（上と下の太さを変えられる）。y は中心の高さ */
  cyl(color: string, dTop: number, dBottom: number, h: number, x: number, y: number, z: number, sides = 10): Mesh {
    return this.add(CreateCylinder(`p${this.n++}`, { height: h, diameterTop: dTop, diameterBottom: dBottom, tessellation: sides }, this.scene), color, x, y, z);
  }

  sphere(color: string, d: number, x: number, y: number, z: number, sy = 1): Mesh {
    const m = this.add(CreateSphere(`p${this.n++}`, { diameter: d, segments: 6 }, this.scene), color, x, y, z);
    m.scaling.y = sy;
    return m;
  }

  /** 四角い屋根（四角錐）。wall の上（baseY）に、w×d より少し大きくかぶせる */
  roof(color: string, w: number, d: number, h: number, baseY: number, over = 1.2): Mesh {
    const m = this.cyl(color, 0, Math.SQRT2, h, 0, baseY + h / 2, 0, 4);
    m.rotation.y = Math.PI / 4;
    m.scaling.x = w + over;
    m.scaling.z = d + over;
    return m;
  }

  /** 足した部品の数 */
  get count(): number {
    return this.list.length;
  }

  /** まとめて1つのメッシュにする（見える状態で返す） */
  build(name: string, glow = 0): Mesh {
    const mesh = bakeTemplate(this.scene, name, this.list, glow);
    mesh.isVisible = true;
    return mesh;
  }
}

/** 配列から番号で取り出す（番号は何でもよい。あふれたら巡る） */
export function pick<T>(list: readonly T[], i: number): T {
  return list[((i % list.length) + list.length) % list.length] as T;
}
