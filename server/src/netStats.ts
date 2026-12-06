import { NET_STATS_INTERVAL_MS } from "@mmorpg/shared";

/** 文字列を UTF-8 で送ったときのバイト数（送るたびに数えるので、配列を作らずに数える） */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      // サロゲートペア（絵文字など）は2つで4バイト
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/**
 * server が送った量を数え、一定間隔（NET_STATS_INTERVAL_MS）で記録に出す。
 * 1人あたりの量は「送った合計 ÷ 秒数 ÷ 入室している人数（間隔の中の平均）」
 */
export class NetStats {
  private bytes = 0;
  private messages = 0;
  /** 配信のたびに足す人数（平均の人数を出すため） */
  private clientSamples = 0;
  private samples = 0;
  private startAt = 0;

  /** 1通送ったら呼ぶ */
  count(text: string): void {
    this.bytes += utf8Length(text);
    this.messages++;
  }

  /**
   * 配信のたびに呼ぶ。間隔がたったら記録に出し、数え直す。
   * 出した記録の値を返す（出さなかったら null）
   */
  tick(now: number, clients: number): { perClient: number; total: number; clients: number } | null {
    if (this.startAt === 0) this.startAt = now;
    this.clientSamples += clients;
    this.samples++;
    const elapsed = now - this.startAt;
    if (elapsed < NET_STATS_INTERVAL_MS) return null;
    const sec = elapsed / 1000;
    const avgClients = this.clientSamples / this.samples;
    const total = Math.round(this.bytes / sec);
    const perClient = avgClients > 0 ? Math.round(this.bytes / sec / avgClients) : 0;
    console.log(
      `[WorldRoom] 送信量 1人あたり ${perClient} B/秒（合計 ${total} B/秒、平均 ${avgClients.toFixed(1)} 人、${Math.round(this.messages / sec)} 通/秒）`,
    );
    this.reset(now);
    return { perClient, total, clients: avgClients };
  }

  /** 数え直す（誰もいなくなったとき） */
  reset(now = 0): void {
    this.bytes = 0;
    this.messages = 0;
    this.clientSamples = 0;
    this.samples = 0;
    this.startAt = now;
  }
}
