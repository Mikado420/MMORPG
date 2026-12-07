import type { SqlLike } from "./playerStore.js";

/**
 * 洞窟に預けた記録の控え（外の部屋の保存領域に置く）。
 *
 * 記録の持ち主は、いつも1つの部屋だけにする：
 * - ふだんは外の部屋（WorldRoom）が持ち主で、合言葉ごとの記録を自分の保存領域に書く
 * - 洞窟に入るとき、外の部屋は記録を保存してから「この合言葉は洞窟 cave に預けた」とここに書く。
 *   預けている間、外の部屋はその記録を読み込んで遊ばせない（書き込むのは洞窟から届いたものだけ）
 * - 洞窟（CaveRoom）は記録を受け取り、変わったら外の部屋に送って保存してもらう。出るとき・切れたときに返す
 * - 預けている合言葉で外の部屋に入ってきたら、外の部屋は洞窟に記録を返してもらってから入れる
 * 預け先と違う洞窟から届いた保存は受け付けないので、二重に保存されて巻き戻ることはない
 *
 * 更新・再起動が起きたとき：
 * - 洞窟が作り直された：洞窟の中の人・敵・宝箱は消えるが、記録は外の部屋に1秒ごとに保存してあるので、
 *   外に入り直すとき（洞窟が知らないと答える）に、その保存を使って取り戻す。作り直された洞窟には二度と入れない
 *   （入れると、宝箱が開き直って持ち物が増える）。外の部屋は、その洞窟を開いている一覧から外す
 * - 外の部屋が作り直された：預けた印は保存領域に残る。洞窟からの保存・返却は、届くまでやり直す
 *
 * 出口から出たときは、どの洞窟から出たか（returned_from）を残し、外の部屋に入るときに、そのダンジョンの入口の前に立つ。
 * returned_from は C6 で足した列で、それより前に書かれた行にはない（D1 の洞窟から出たものとして読む）
 */
export class CaveLeases {
  constructor(private sql: SqlLike) {
    sql.exec(
      `CREATE TABLE IF NOT EXISTS cave_leases (
        token TEXT PRIMARY KEY,
        cave TEXT,
        return_until INTEGER NOT NULL DEFAULT 0
      )`,
    );
    // 前からある表には、出てきた洞窟の列を足す（足したことがあれば何もしない）
    const cols = sql.exec("PRAGMA table_info(cave_leases)").toArray();
    if (!cols.some((c) => c.name === "returned_from")) sql.exec("ALTER TABLE cave_leases ADD COLUMN returned_from TEXT");
  }

  /** その合言葉の記録を預けている洞窟（預けていなければ null） */
  caveOf(token: string): string | null {
    const row = this.sql.exec("SELECT cave FROM cave_leases WHERE token = ?", token).toArray()[0];
    return typeof row?.cave === "string" ? row.cave : null;
  }

  /** 洞窟に預ける */
  lend(token: string, cave: string): void {
    this.sql.exec(
      `INSERT INTO cave_leases (token, cave, return_until) VALUES (?, ?, 0)
       ON CONFLICT(token) DO UPDATE SET cave = excluded.cave, return_until = 0`,
      token,
      cave,
    );
  }

  /**
   * 洞窟から返してもらう。預け先が cave でなければ何もせず false。
   * 出口から出たとき（exited）は、しばらくのあいだ「入口の前に戻る」印を残す
   */
  giveBack(token: string, cave: string, exited: boolean, now: number): boolean {
    if (this.caveOf(token) !== cave) return false;
    if (exited) this.sql.exec("UPDATE cave_leases SET cave = NULL, return_until = ?, returned_from = ? WHERE token = ?", now, cave, token);
    else this.sql.exec("DELETE FROM cave_leases WHERE token = ?", token);
    return true;
  }

  /** 洞窟が返してくれないときに、外の部屋が取り戻す（このあと洞窟から届く保存は受け付けない） */
  reclaim(token: string): void {
    this.sql.exec("DELETE FROM cave_leases WHERE token = ?", token);
  }

  /**
   * 洞窟の出口から出てきたところなら、出てきた洞窟の番号（印は1回で消える）。
   * そうでなければ null。古い行で番号が残っていなければ ""（D1 の洞窟として扱う）
   */
  takeReturn(token: string, now: number, windowMs: number): string | null {
    const row = this.sql.exec("SELECT cave, return_until, returned_from FROM cave_leases WHERE token = ?", token).toArray()[0];
    if (!row || typeof row.cave === "string") return null;
    this.sql.exec("DELETE FROM cave_leases WHERE token = ?", token);
    if (typeof row.return_until !== "number" || now - row.return_until > windowMs) return null;
    return typeof row.returned_from === "string" ? row.returned_from : "";
  }
}
