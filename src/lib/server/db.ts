import "server-only";

/**
 * Local SQLite database via the Node built-in driver (node:sqlite, Node >= 22.5).
 * The file lives in .data/ (gitignored). No external services required.
 *
 * For production at scale, swap this module for a Postgres/Prisma data layer —
 * everything else consumes the exported repositories, not the driver.
 */

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

let db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (db) return db;
  const dir = path.join(process.cwd(), ".data");
  mkdirSync(dir, { recursive: true });
  db = new DatabaseSync(path.join(dir, "guitarflow.db"));
  db.exec("PRAGMA journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name          TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at    INTEGER NOT NULL
    )
  `);
  return db;
}
