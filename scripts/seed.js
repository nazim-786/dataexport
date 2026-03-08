

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const TOTAL_ROWS = 100_000;
const BATCH_SIZE = 10_000;

const DB_PATH = path.join(process.cwd(), 'data', 'app.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');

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
  CREATE INDEX IF NOT EXISTS idx_emp_department ON employees(department);
  CREATE INDEX IF NOT EXISTS idx_emp_role       ON employees(role);
  CREATE INDEX IF NOT EXISTS idx_emp_location   ON employees(location);
  CREATE INDEX IF NOT EXISTS idx_emp_status     ON employees(status);
  CREATE INDEX IF NOT EXISTS idx_emp_salary     ON employees(salary);
  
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

const existing = db.prepare('SELECT COUNT(*) as cnt FROM employees').get();
if (existing.cnt >= TOTAL_ROWS) {
  console.log(`Database already has ${existing.cnt} rows. Skipping seed.`);
  process.exit(0);
}

const DEPARTMENTS = ['Engineering', 'Marketing', 'Sales', 'HR', 'Finance', 'Legal', 'Operations', 'Product'];
const ROLES = ['Engineer', 'Manager', 'Director', 'Analyst', 'Coordinator', 'Lead', 'VP', 'Associate'];
const LOCATIONS = ['New York', 'San Francisco', 'Austin', 'Chicago', 'Seattle', 'Boston', 'Remote', 'London'];
const STATUSES = ['active', 'active', 'active', 'active', 'inactive', 'on_leave'];
const FIRST_NAMES = ['Alex', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Jamie', 'Drew', 'Avery', 'Quinn',
  'Blake', 'Cameron', 'Dakota', 'Elliot', 'Finley', 'Harley', 'Hayden', 'Hunter', 'Jesse', 'Kendall'];
const LAST_NAMES = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Wilson',
  'Martinez', 'Anderson', 'Taylor', 'Thomas', 'Jackson', 'White', 'Harris', 'Martin', 'Thompson', 'Young', 'Allen'];

const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const insert = db.prepare(`
  INSERT INTO employees (name, email, department, role, salary, location, status, hire_date, manager)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const insertMany = db.transaction((rows) => {
  for (const r of rows) insert.run(...r);
});

console.log(`Seeding ${TOTAL_ROWS.toLocaleString()} rows...`);
const start = Date.now();

let seeded = 0;
while (seeded < TOTAL_ROWS) {
  const batch = [];
  const batchEnd = Math.min(seeded + BATCH_SIZE, TOTAL_ROWS);

  for (let i = seeded; i < batchEnd; i++) {
    const first = rand(FIRST_NAMES);
    const last = rand(LAST_NAMES);
    const name = `${first} ${last}`;
    const email = `${first.toLowerCase()}.${last.toLowerCase()}${i}@acme.com`;
    const dept = rand(DEPARTMENTS);
    const role = rand(ROLES);
    const salary = randInt(45_000, 250_000);
    const location = rand(LOCATIONS);
    const status = rand(STATUSES);
    const year = randInt(2010, 2024);
    const month = String(randInt(1, 12)).padStart(2, '0');
    const day = String(randInt(1, 28)).padStart(2, '0');
    const hireDate = `${year}-${month}-${day}`;
    const mgr = `${rand(FIRST_NAMES)} ${rand(LAST_NAMES)}`;
    batch.push([name, email, dept, role, salary, location, status, hireDate, mgr]);
  }

  insertMany(batch);
  seeded = batchEnd;
  process.stdout.write(`\r  ${seeded.toLocaleString()} / ${TOTAL_ROWS.toLocaleString()} rows`);
}

const elapsed = ((Date.now() - start) / 1000).toFixed(1);
console.log(`\nDone in ${elapsed}s.`);
