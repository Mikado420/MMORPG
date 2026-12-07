import { DatabaseSync } from "node:sqlite";
import type { SqlLike } from "../src/playerStore.js";

/** Durable Object の SQLite の代わりに、Node.js の SQLite（メモリの中だけ）を使う */
export function memorySql(): SqlLike & { db: DatabaseSync } {
  const db = new DatabaseSync(":memory:");
  return {
    db,
    exec(query, ...bindings) {
      const stmt = db.prepare(query);
      const rows = /^\s*(SELECT|WITH|PRAGMA)/i.test(query) ? stmt.all(...bindings) : (stmt.run(...bindings), []);
      return { toArray: () => rows as Array<Record<string, unknown>> };
    },
  };
}
