import { audio } from "./audio/audio";
import { playEnemyVoice } from "./audio/gameSounds";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import {
  ENEMY_DEFS,
  REMOTE_INTERP_DELAY_MS,
  bossMistLevel,
  type CombatTarget,
  type EnemyAct,
  type EnemySnapshot,
  type HitEvent,
} from "@mmorpg/shared";
import type { CombatOverlay } from "./combatOverlay";
import { animateEnemy, type AnimState } from "./enemyAnim";
import { createEnemyMesh } from "./enemyMeshes";
import { EnemyShots } from "./enemyShots";
import { hiddenUnderWater } from "./lakeEnemyAnim";
import { hoverOf } from "./gorgeEnemyAnim";
import { GorgeFx } from "./gorge/gorgeFx";
import { lerpAngle } from "./playerMesh";
import { ForestFx } from "./forest/forestFx";
import { GuardianFx } from "./ruin/guardianFx";
import { applyHitReact, newHitReact, startHitReact, type HitReact } from "./fx/enemyHitFx";
import { SkillHitFx } from "./fx/skillHitFx";
import { graphicsLevel } from "./graphics";
import { HIT_FX } from "./fx/fxConfig";
import { COMBAT_UI, ENEMY_BAR_HEIGHT, RAGE_LOOK } from "./sceneConfig";
import type { Ground } from "./ground";

/** ある時刻に受け取った敵の位置と動き */
interface Frame {
  t: number;
  x: number;
  z: number;
  facing: number;
  act: EnemyAct;
}

interface EnemyEntry {
  /** 最後に届いた状態 */
  snap: EnemySnapshot;
  mesh: AbstractMesh;
  /** 届いた位置（古い順）。少し遅らせて、2つの間を補って動かす */
  buf: Frame[];
  anim: AnimState;
  /** 頭の上に出す名前（例：草原スライム Lv2） */
  label: string;
  /** 攻撃を受けた反応（白く光る・のけぞる） */
  react: HitReact;
}

/**
 * 敵の表示。server から届いた位置・動き・HP を、ほかのプレイヤーと同じく
 * 少し遅らせて（REMOTE_INTERP_DELAY_MS）なめらかに見せる。誰の画面でも同じ動きになる。
 * HP のバーとダメージの数字は CombatOverlay に出す
 */
export class EnemyView {
  private enemies = new Map<string, EnemyEntry>();
  private tmp = new Vector3();
  private shots: EnemyShots;
  /** 遺跡の番人の目・光線・背中の弱点の光 */
  private guardianFx: GuardianFx;
  /** トレントの叩きつけの予告と、マッシドの胞子の雲 */
  private forestFx: ForestFx;
  /** ミストフェアリーの冷たい霧の輪 */
  private gorgeFx: GorgeFx;
  /** プレイヤーの今の足元の位置（のけぞる向きを決める）。main が設定する */
  attackerFoot: (id: string) => Vector3 | null = () => null;
  /** 自分の攻撃が敵に当たった（強い攻撃なら heavy）。ヒットストップとカメラの揺れに使う */
  onMyHit: ((heavy: boolean, big: boolean) => void) | null = null;
  /** スキルが当たった所に出す、属性の光と粒 */
  private skillFx: SkillHitFx;

  constructor(
    private scene: Scene,
    private terrain: Ground,
    private overlay: CombatOverlay,
  ) {
    this.shots = new EnemyShots(scene);
    this.guardianFx = new GuardianFx(scene);
    this.forestFx = new ForestFx(scene, terrain);
    this.gorgeFx = new GorgeFx(scene, terrain);
    this.skillFx = new SkillHitFx(scene, graphicsLevel());
  }

  /** 向きの補正に使う、攻撃できる敵の一覧（client の予測用。server に近い、最新の位置を使う） */
  *targets(): Iterable<CombatTarget> {
    for (const { snap } of this.enemies.values()) {
      // 水の中に潜っている敵（アギト）は、server でも攻撃が当たらない
      if (snap.hp > 0 && !hiddenUnderWater(snap.kind, snap.act, snap.x, snap.z)) yield { x: snap.x, z: snap.z, radius: ENEMY_DEFS[snap.kind].radius };
    }
  }

  /** server から状態が届いたら呼ぶ（now は performance.now()） */
  onState(enemies: readonly EnemySnapshot[], hits: readonly HitEvent[], selfId: string, now: number): void {
    const seen = new Set<string>();
    for (const snap of enemies) {
      seen.add(snap.id);
      const frame: Frame = { t: now, x: snap.x, z: snap.z, facing: snap.facing, act: snap.act };
      const e = this.enemies.get(snap.id);
      if (!e) {
        this.enemies.set(snap.id, this.create(snap, frame));
        continue;
      }
      // 倒れていた敵が戻ってきたら、元の場所へ一気に移す（間を補わない）
      if (e.snap.hp <= 0 && snap.hp > 0) {
        e.buf = [frame];
        e.anim.down = 0;
      } else {
        e.buf.push(frame);
      }
      this.callVoice(e.snap, snap);
      e.snap = snap;
    }
    for (const [id, e] of this.enemies) {
      if (!seen.has(id)) {
        e.mesh.dispose();
        this.shots.remove(id);
        this.guardianFx.remove(id);
        this.forestFx.remove(id);
        this.gorgeFx.remove(id);
        this.enemies.delete(id);
      }
    }
    // 敵に当たった攻撃：ダメージの数字を出し、敵を揺らす。仲間に治された敵は緑の数字を出す
    for (const hit of hits) {
      const e = this.enemies.get(hit.targetId);
      if (!e) continue;
      const pos = this.positionOf(e);
      pos.y += COMBAT_UI.damageNumberHeight;
      if (hit.heal) {
        this.overlay.addFloat(pos, `+${hit.damage}`, "heal");
        audio.play("heal", { at: { x: pos.x, z: pos.z } });
        continue;
      }
      e.anim.shake = COMBAT_UI.hitShakeSec;
      // 攻撃してきた側から押されて、白く光る。見つからなければ、向いている側から押されたことにする
      const from = this.attackerFoot(hit.attackerId);
      const dirX = from ? pos.x - from.x : -Math.sin(e.snap.facing);
      const dirZ = from ? pos.z - from.z : -Math.cos(e.snap.facing);
      startHitReact(e.react, dirX, dirZ);
      const heavy = !!hit.weak || !!hit.crit || hit.damage >= HIT_FX.heavyDamage;
      if (hit.attackerId === selfId) this.onMyHit?.(heavy, hit.skill === 2);
      if (hit.skill) this.skillFx.burst(pos.x, pos.y - COMBAT_UI.damageNumberHeight * 0.4, pos.z, hit.element ?? "none", hit.skill === 2);
      // 当たった音（自分の攻撃は大きく、ほかの人の攻撃は当たった場所の遠さで小さく）
      audio.play(hit.crit ? "crit" : heavy ? "hitHeavy" : "hit", hit.attackerId === selfId ? {} : { at: { x: pos.x, z: pos.z }, others: true });
      // 弱点（番人の背中）に当たったら、そうと分かるように出す。会心は大きく金色で出す
      const text = hit.weak ? `弱点！${hit.damage}` : String(hit.damage);
      const mine = hit.attackerId === selfId;
      const kind = hit.crit ? "crit" : mine && hit.skill ? (hit.skill === 2 ? "skillBig" : "skill") : mine ? "mine" : "other";
      this.overlay.addFloat(pos, text, kind, heavy);
    }
  }

  /** 構え・突進・倒れたときの声（前の状態 a から新しい状態 b への変わり目で鳴らす） */
  private callVoice(a: EnemySnapshot, b: EnemySnapshot): void {
    const at = { x: b.x, z: b.z };
    if (a.hp > 0 && b.hp <= 0) playEnemyVoice(b.kind, at, "down");
    else if (b.hp > 0 && b.act === "windup" && a.act !== "windup") playEnemyVoice(b.kind, at, "windup");
    else if (b.hp > 0 && b.act === "dash" && a.act !== "dash" && a.act !== "windup") playEnemyVoice(b.kind, at, "attack");
    else if (b.hp > 0 && b.tail === 1 && a.tail !== 1) playEnemyVoice(b.kind, at, "windup");
  }

  /** 毎フレーム呼ぶ（now は performance.now()。cameraPos から遠い敵の HP のバーは出さない） */
  update(now: number, dt: number, cameraPos: Vector3): void {
    const renderT = now - REMOTE_INTERP_DELAY_MS;
    this.forestFx.tick(dt);
    this.gorgeFx.tick(dt);
    this.skillFx.tick(dt);
    for (const e of this.enemies.values()) {
      const { buf, snap, mesh } = e;
      // 表示する時刻より前の、いらない位置を捨てる
      while (buf.length >= 2 && buf[1]!.t <= renderT) buf.shift();
      const a = buf[0]!;
      const b = buf[1];
      let x = a.x;
      let z = a.z;
      let facing = a.facing;
      if (b && renderT > a.t) {
        const k = (renderT - a.t) / (b.t - a.t);
        x = a.x + (b.x - a.x) * k;
        z = a.z + (b.z - a.z) * k;
        facing = lerpAngle(a.facing, b.facing, k);
      }
      const ground = this.terrain.standHeight(x, z);
      e.anim.hide = snap.hide === 1;
      e.anim.tail = snap.tail === 1;
      animateEnemy(mesh, snap.kind, a.act, e.anim, x, z, ground, facing, snap.hp > 0, dt);
      applyHitReact(e.react, mesh, facing, dt);
      this.shots.update(snap.id, snap.kind, snap.hp > 0 ? a.act : "idle", x, z, ground, facing, dt);
      this.guardianFx.update(snap.id, snap.kind, snap.hp > 0 ? a.act : "idle", x, z, ground, facing, dt);
      this.forestFx.update(snap.id, snap.kind, a.act, snap.hp > 0, x, z, facing, snap.x, snap.z);
      this.gorgeFx.update(snap.id, snap.kind, a.act, snap.hp > 0, x, z, ground, snap.tail === 1);

      // 岩に化けている敵は、名前も HP のバーも出さない（岩にしか見えない）
      if (snap.hp <= 0 || snap.hide === 1 || hiddenUnderWater(snap.kind, a.act, x, z)) continue;
      // 激昂した敵は、ひとまわり大きく見せ、名前に【激昂】を付ける
      if (snap.rage) mesh.scaling.scaleInPlace(RAGE_LOOK.scale);
      this.tmp.set(x, ground + barHeight(snap), z);
      if (Vector3.Distance(this.tmp, cameraPos) < COMBAT_UI.enemyBarDistance) {
        this.overlay.showBar(snap.id, this.tmp, snap.hp, snap.maxHp, snap.rage ? `${RAGE_LOOK.label}${e.label}` : e.label);
      }
    }
  }

  /** 全部消す（切断したとき） */
  clear(): void {
    for (const e of this.enemies.values()) e.mesh.dispose();
    this.enemies.clear();
    this.shots.clear();
    this.guardianFx.clear();
    this.forestFx.clear();
    this.gorgeFx.clear();
  }

  /**
   * ミストドラゴンのそばの霧の濃さ（0〜1）。(x, z) は自分の位置。生きているミストドラゴンが近いほど濃い（画面の霧を濃くするのに使う）
   */
  mistLevel(x: number, z: number): number {
    let level = 0;
    for (const { snap } of this.enemies.values()) {
      const mist = ENEMY_DEFS[snap.kind].mist;
      if (!mist || snap.hp <= 0) continue;
      level = Math.max(level, bossMistLevel(Math.hypot(snap.x - x, snap.z - z), mist.radius));
    }
    return level;
  }

  private create(snap: EnemySnapshot, frame: Frame): EnemyEntry {
    const mesh = createEnemyMesh(this.scene, snap.kind, `enemy-${snap.id}`);
    const name = ENEMY_DEFS[snap.kind].name;
    const def = ENEMY_DEFS[snap.kind];
    const label = snap.kind === "scarecrow" ? name : `${def.boss ? "【ボス】" : ""}${name} Lv${snap.level}`;
    // 倒れている敵は、倒れた姿から始める
    const down = snap.hp > 0 ? 0 : 1;
    return { snap, mesh, buf: [frame], anim: { time: Math.random() * 10, shake: 0, down }, label, react: newHitReact() };
  }

  /** 今見えている足元の位置 */
  private positionOf(e: EnemyEntry): Vector3 {
    const p = e.mesh.position;
    return new Vector3(p.x, this.terrain.standHeight(p.x, p.z), p.z);
  }
}

/** HP のバーを出す高さ（足元から、m） */
function barHeight(snap: EnemySnapshot): number {
  return ENEMY_BAR_HEIGHT[snap.kind] + hoverOf(snap.kind);
}
