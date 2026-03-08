
import fs from 'fs';
import path from 'path';
import { getDb } from './db';
import { buildWhereClause } from './query-builder';
import { ExportJob, Filters, Employee } from '@/types';
const INTER_CHUNK_DELAY_MS = 50;
export const EXPORTS_DIR = path.join(process.cwd(), 'exports');
function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
function ensureExportsDir() {
  fs.mkdirSync(EXPORTS_DIR, { recursive: true });
}
const CSV_COLUMNS: (keyof Employee)[] = [
  'id', 'name', 'email', 'department', 'role',
  'salary', 'location', 'status', 'hire_date', 'manager'
];
const CSV_HEADER = CSV_COLUMNS.join(',') + '\n';
function rowToCsvLine(row: Employee): string {
  return CSV_COLUMNS.map(col => {
    const val = String(row[col] ?? '');
    if (val.includes(',') || val.includes('"') || val.includes('\n')) {
      return '"' + val.replace(/"/g, '""') + '"';
    }
    return val;
  }).join(',') + '\n';
}
export function createJob(filters: Filters, chunkSize = 5000): ExportJob {
  const db = getDb();
  const { v4: uuidv4 } = require('uuid');
  const id = uuidv4();
  const now = new Date().toISOString();
  const { sql: whereSql, params: whereParams } = buildWhereClause(filters);
  const countRow = db.prepare(`SELECT COUNT(*) as cnt FROM employees ${whereSql}`)
    .get(...whereParams) as { cnt: number };
  const job: ExportJob = {
    id,
    status: 'queued',
    filters,
    total_rows: countRow.cnt,
    processed_rows: 0,
    cursor: 0,
    chunk_size: chunkSize,
    created_at: now,
    updated_at: now,
  };
  db.prepare(`
    INSERT INTO export_jobs
      (id, status, filters, total_rows, processed_rows, cursor, chunk_size, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    job.id, job.status, JSON.stringify(job.filters),
    job.total_rows, job.processed_rows, job.cursor,
    job.chunk_size, job.created_at, job.updated_at
  );
  return job;
}
export function getJob(id: string): ExportJob | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM export_jobs WHERE id = ?').get(id) as any;
  if (!row) return null;
  return {
    ...row,
    filters: JSON.parse(row.filters),
  };
}
function updateJob(id: string, patch: Partial<ExportJob>) {
  const db = getDb();
  const fields = Object.keys(patch)
    .map(k => `${k} = ?`)
    .join(', ');
  const values = Object.values(patch);
  db.prepare(`UPDATE export_jobs SET ${fields}, updated_at = ? WHERE id = ?`)
    .run(...values, new Date().toISOString(), id);
}
export async function runExport(jobId: string): Promise<void> {
  ensureExportsDir();
  const db = getDb();
  const job = getJob(jobId);
  if (!job) throw new Error(`Job ${jobId} not found`);
  const filePath = path.join(EXPORTS_DIR, `${jobId}.csv`);
  const isResume = job.cursor > 0 && fs.existsSync(filePath);
  updateJob(jobId, { status: 'processing', file_path: filePath });
  const writeStream = fs.createWriteStream(filePath, {
    flags: isResume ? 'a' : 'w', 
    encoding: 'utf8',
  });
  if (!isResume) {
    writeStream.write(CSV_HEADER);
  }
  let cursor = job.cursor;
  let processedRows = job.processed_rows;
  const { sql: whereSql, params: whereParams } = buildWhereClause(job.filters);
  const chunkQuery = db.prepare(`
    SELECT * FROM employees
    ${whereSql ? whereSql + ' AND id > ?' : 'WHERE id > ?'}
    ORDER BY id
    LIMIT ?
  `);
  try {
    while (true) {
      const rows = chunkQuery.all(
        ...whereParams, cursor, job.chunk_size
      ) as Employee[];

      if (rows.length === 0) break;
      let csvChunk = '';
      for (const row of rows) {
        csvChunk += rowToCsvLine(row);
      }
      await new Promise<void>((resolve, reject) => {
        writeStream.write(csvChunk, (err) => err ? reject(err) : resolve());
      });
      cursor = rows[rows.length - 1].id;
      processedRows += rows.length;
      updateJob(jobId, { cursor, processed_rows: processedRows });
      await sleep(INTER_CHUNK_DELAY_MS);
    }
    await new Promise<void>((resolve, reject) => {
      writeStream.end((err: Error | null | undefined) => err ? reject(err) : resolve());
    });
    updateJob(jobId, {
      status: 'done',
      processed_rows: processedRows,
      file_path: filePath,
    });

  } catch (err: any) {
    writeStream.destroy();
    updateJob(jobId, {
      status: 'failed',
      error: err.message ?? String(err),
    });
    throw err;
  }
}
