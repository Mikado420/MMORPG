import { BARRIER, BARRIER_NOTICE_M, barrierOpen, barrierText, type DungeonId } from "@mmorpg/shared";

/**
 * 聖域の結界の、通れる・通れないの知らせ。通れるかどうかは server が決める（shared の同じ式）。
 * ここでは、server から届いた中ボスの記録を覚え、結界のそばに来たときに知らせを1回だけ出し、
 * 結界の光の壁と歩く判定（先に止まる）を切り替える
 */
export class BarrierGuard {
  private bosses: readonly DungeonId[] = [];
  private near = false;
  /** お知らせを出す */
  notify: (text: string, big?: boolean) => void = () => {};

  constructor(
    private terrain: { barrierClosed: boolean },
    private visual: { setClosed(closed: boolean): void },
  ) {
    this.apply();
  }

  /** server から届いた中ボスの記録（届くまでは、ない人として扱う） */
  setBosses(bosses: readonly DungeonId[]): void {
    this.bosses = bosses;
    this.apply();
  }

  private apply(): void {
    const closed = !barrierOpen(this.bosses);
    this.terrain.barrierClosed = closed;
    this.visual.setClosed(closed);
  }

  /** 毎フレーム呼ぶ（x, z はプレイヤーの位置） */
  update(x: number, z: number): void {
    const d = Math.hypot(x - BARRIER.x, z - BARRIER.z);
    const near = d < BARRIER.radius + BARRIER_NOTICE_M;
    if (near === this.near) return;
    // 少し離れてから戻ると、また知らせる（行ったり来たりで毎フレーム出ないように、出る距離と消える距離をずらす）
    if (!near && d < BARRIER.radius + BARRIER_NOTICE_M * 2) return;
    this.near = near;
    if (!near) return;
    this.notify(barrierText(this.bosses), true);
  }
}
