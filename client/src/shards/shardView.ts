import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import {
  HIDDEN_CHESTS,
  HIDDEN_CHEST_SPARKLE_RANGE,
  POIS,
  SHARD_PICK_RANGE,
  SHARD_SENSE_RANGE,
  WIND_SHARDS,
  WIND_SHARD_TOTAL,
  type PoiDef,
  type PoiStateMessage,
  type ShardClaimResultMessage,
  type ShardResultMessage,
} from "@mmorpg/shared";
import type { Terrain } from "../terrain/terrain";
import { Parts } from "../town/parts";
import { audio } from "../audio/audio";

/** この距離（m）より近いものだけ、作って動かす */
const NEAR_BUILD = 90;
/** 拾いたい頼みを、同じ欠片へもう一度送るまでの時間（秒） */
const RETRY_SEC = 1;

const FAIL_TEXT: Record<string, string> = { bag: "防具の袋がいっぱいで受け取れません", none: "", far: "", dead: "", unknown: "", taken: "" };

interface ShardNode {
  x: number;
  z: number;
  y: number;
  crystal: Mesh | null;
  beam: Mesh | null;
  /** 範囲に入ったことがある（入った瞬間に音を鳴らす） */
  sensed: boolean;
  retry: number;
}

/**
 * 風の欠片（光る小さな結晶）と、隠し宝箱のまわりのしるし（茂み・岩・きらきらした光）。
 * 欠片は近づく（SHARD_PICK_RANGE）と自動で拾おうとする。拾えたかどうかは server が決める
 */
export class ShardView {
  /** 拾った欠片 */
  collected = new Set<string>();
  /** もらったごほうび */
  rewards: number[] = [];
  private nodes = new Map<string, ShardNode>();
  private chests = new Map<string, { poi: PoiDef; y: number; sparkle: Mesh | null }>();
  private opened = new Set<string>();
  private t = 0;
  private pingTimer = 0;
  private first = true;
  notify: (text: string, big?: boolean) => void = () => {};
  onPick: (id: string) => void = () => {};
  /** 受付に話しかけたとき、ごほうびをもらう頼みを送る */
  claim: () => void = () => {};
  /** 拾った数などが変わったとき呼ばれる（記録のタブを直す） */
  onChange: () => void = () => {};

  constructor(private scene: Scene, terrain: Terrain) {
    for (const s of WIND_SHARDS) this.nodes.set(s.id, { x: s.x, z: s.z, y: terrain.standHeight(s.x, s.z), crystal: null, beam: null, sensed: false, retry: 0 });
    for (const h of HIDDEN_CHESTS) {
      const poi = POIS.find((p) => p.id === `chest_${h.col}_${h.row}`)!;
      const y = terrain.standHeight(poi.x, poi.z);
      this.coverChest(poi, y);
      this.chests.set(poi.id, { poi, y, sparkle: null });
    }
  }

  /** 宝箱を隠す茂みと岩（動かない。1つにまとめる） */
  private coverChest(poi: PoiDef, y: number): void {
    const p = new Parts(this.scene);
    const a = (poi.col * 7 + poi.row * 13) % 6; // 場所ごとに、隠す向きを変える
    const ang = (a / 6) * Math.PI * 2;
    for (let i = 0; i < 3; i++) {
      const w = ang + (i - 1) * 0.9;
      const x = Math.cos(w) * 1.9;
      const z = Math.sin(w) * 1.9;
      if (i === 1) p.sphere("#8C8C86", 2.4, x, 0.6, z, 0.7);
      else {
        p.sphere("#3F7A3C", 2.2, x, 0.8, z, 0.75);
        p.sphere("#4F8F46", 1.5, x * 0.8, 1.3, z * 0.8 + 0.3, 0.8);
      }
    }
    const m = p.build(`hidden-cover-${poi.id}`);
    m.position.set(poi.x, y, poi.z);
    m.isPickable = false;
    m.freezeWorldMatrix();
  }

  /** 場所の記録が届いた（拾った欠片・開けた宝箱・もらったごほうび） */
  setState(msg: PoiStateMessage): void {
    this.collected = new Set(msg.shards);
    this.rewards = msg.shardRewards;
    this.opened = new Set(msg.opened);
    for (const [id, n] of this.nodes) if (this.collected.has(id)) this.hide(n);
    this.first = false;
    this.onChange();
  }

  private hide(n: ShardNode): void {
    n.crystal?.setEnabled(false);
    n.beam?.setEnabled(false);
  }

  /** 拾えたか（頼んだ人にだけ届く） */
  showResult(m: ShardResultMessage): void {
    if (!m.ok) return;
    this.collected.add(m.shard);
    const n = this.nodes.get(m.shard);
    if (n) this.hide(n);
    audio.play("shard", { pitch: 1.6, vol: 1.15 });
    this.notify(`風の欠片を見つけた（${m.count}/${WIND_SHARD_TOTAL}）`, true);
    this.onChange();
  }

  /** 受付のごほうびをもらえたか */
  showClaim(m: ShardClaimResultMessage): void {
    if (m.ok) {
      this.rewards = [...this.rewards, m.reward];
      this.notify(`ギルドのごほうび（${m.reward}個）：${m.text}`, true);
      audio.play("shard", { pitch: 1.2, vol: 1.15 });
      this.onChange();
    } else if (FAIL_TEXT[m.reason]) this.notify(FAIL_TEXT[m.reason]!);
  }

  private crystal(n: ShardNode, id: string): Mesh {
    const p = new Parts(this.scene);
    p.cyl("#8FEFFF", 0, 0.5, 0.55, 0, 0.62, 0, 5);
    p.cyl("#BFF8FF", 0.5, 0, 0.45, 0, 0.17, 0, 5);
    const m = p.build(`shard-${id}`, 0.9);
    m.position.set(n.x, n.y + 0.9, n.z);
    m.isPickable = false;
    return m;
  }

  private beam(n: ShardNode, id: string): Mesh {
    const p = new Parts(this.scene);
    p.cyl("#BFF8FF", 0.12, 0.12, 7, 0, 3.5, 0, 6);
    const m = p.build(`shard-beam-${id}`, 0.8);
    m.position.set(n.x, n.y, n.z);
    m.isPickable = false;
    m.freezeWorldMatrix();
    return m;
  }

  private sparkle(c: { poi: PoiDef; y: number }): Mesh {
    const p = new Parts(this.scene);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      p.sphere(i % 2 ? "#FFD84A" : "#FFFFFF", 0.36, Math.cos(a) * (0.5 + (i % 3) * 0.35), 0.4 + i * 0.4, Math.sin(a) * (0.5 + (i % 3) * 0.35));
    }
    const m = p.build(`hidden-sparkle-${c.poi.id}`, 1);
    m.position.set(c.poi.x, c.y + 0.8, c.poi.z);
    m.isPickable = false;
    return m;
  }

  update(dt: number, x: number, z: number, online: boolean): void {
    this.t += dt;
    let nearest = Infinity;
    for (const s of WIND_SHARDS) {
      const n = this.nodes.get(s.id)!;
      if (this.collected.has(s.id)) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      const near = d <= NEAR_BUILD;
      if (near && !n.crystal) n.crystal = this.crystal(n, s.id);
      n.crystal?.setEnabled(near);
      const sensed = d <= SHARD_SENSE_RANGE;
      if (sensed && !n.beam) n.beam = this.beam(n, s.id);
      n.beam?.setEnabled(sensed);
      if (n.crystal && near) {
        n.crystal.rotation.y = this.t * 1.4;
        n.crystal.position.y = n.y + 0.9 + Math.sin(this.t * 2 + n.x) * 0.15;
        const pulse = sensed ? 1.25 + Math.sin(this.t * 6) * 0.15 : 1;
        n.crystal.scaling.setAll(pulse);
      }
      if (sensed) nearest = Math.min(nearest, d);
      if (sensed && !n.sensed && !this.first) audio.play("shard", { vol: 0.7 });
      n.sensed = sensed;
      n.retry -= dt;
      if (online && d <= SHARD_PICK_RANGE && n.retry <= 0) {
        n.retry = RETRY_SEC;
        this.onPick(s.id);
      }
    }
    // 近くに欠片があるあいだ、近いほど速く、高い音を鳴らし続ける
    this.pingTimer -= dt;
    if (nearest < Infinity && this.pingTimer <= 0) {
      const close = 1 - nearest / SHARD_SENSE_RANGE;
      this.pingTimer = 2.2 - close * 1.6;
      audio.play("shard", { pitch: 0.8 + close * 0.5, vol: 0.35 });
    }
    for (const [id, c] of this.chests) {
      const on = !this.opened.has(id) && Math.hypot(c.poi.x - x, c.poi.z - z) <= HIDDEN_CHEST_SPARKLE_RANGE;
      if (on && !c.sparkle) c.sparkle = this.sparkle(c);
      c.sparkle?.setEnabled(on);
      if (c.sparkle && on) {
        c.sparkle.rotation.y = this.t * 0.8;
        c.sparkle.position.y = c.y + 0.8 + Math.sin(this.t * 2.5 + c.poi.x) * 0.2;
        c.sparkle.scaling.setAll(0.85 + Math.sin(this.t * 5 + c.poi.z) * 0.15);
      }
    }
  }

  /** つながりが切れたら、記録を空に戻す */
  reset(): void {
    this.collected.clear();
    this.rewards = [];
    this.opened.clear();
    this.first = true;
    for (const n of this.nodes.values()) {
      n.sensed = false;
    }
  }
}
