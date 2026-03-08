
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DB_PATH = path.join(process.cwd(), 'data', 'app.db');

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

  _db = new Database(DB_PATH);


  _db.pragma('journal_mode = WAL');


  _db.pragma('synchronous = NORMAL');


  _db.pragma('cache_size = -65536');

  _db.pragma('busy_timeout = 5000');

  initSchema(_db);
  return _db;
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT    NOT NULL,
      email       TEXT    NOT NULL,
      department  TEXT    NOT NULL,
      role        TEXT    NOT NULL,
      salary      INTEGER NOT NULL,
      location    TEXT    NOT NULL,
      status      TEXT    NOT NULL DEFAULT 'active',
      hire_date   TEXT    NOT NULL,
      manager     TEXT    NOT NULL
    );

    -- Covering indexes for every filterable column.
    -- Each export query hits at most one index, keeping the DB load minimal.
    CREATE INDEX IF NOT EXISTS idx_emp_department ON employees(department);
    CREATE INDEX IF NOT EXISTS idx_emp_role       ON employees(role);
    CREATE INDEX IF NOT EXISTS idx_emp_location   ON employees(location);
    CREATE INDEX IF NOT EXISTS idx_emp_status     ON employees(status);
    CREATE INDEX IF NOT EXISTS idx_emp_salary     ON employees(salary);

    -- Export jobs table — persists across server restarts, enabling resume
    CREATE TABLE IF NOT EXISTS export_jobs (
      id             TEXT    PRIMARY KEY,
      status         TEXT    NOT NULL DEFAULT 'queued',
      filters        TEXT    NOT NULL DEFAULT '{}',
      total_rows     INTEGER NOT NULL DEFAULT 0,
      processed_rows INTEGER NOT NULL DEFAULT 0,
      cursor         INTEGER NOT NULL DEFAULT 0,
      chunk_size     INTEGER NOT NULL DEFAULT 5000,
      created_at     TEXT    NOT NULL,
      updated_at     TEXT    NOT NULL,
      error          TEXT,
      file_path      TEXT
    );
  `);
}
