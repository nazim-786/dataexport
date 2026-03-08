// app/api/jobs/[id]/resume/route.ts
// POST /api/jobs/:id/resume  — resume a failed export from its last cursor

import { NextRequest, NextResponse } from 'next/server';
import { getJob, runExport } from '@/lib/export-engine';
import { getDb } from '@/lib/db';

export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const job = getJob(params.id);
  if (!job) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  if (job.status === 'processing') {
    return NextResponse.json({ error: 'Job is already running' }, { status: 409 });
  }

  if (job.status === 'done') {
    return NextResponse.json({ error: 'Job is already complete' }, { status: 400 });
  }

  // Reset to queued so the engine transitions it to processing
  const db = getDb();
  db.prepare(`UPDATE export_jobs SET status = 'queued', error = NULL, updated_at = ? WHERE id = ?`)
    .run(new Date().toISOString(), job.id);

  // Resume from the persisted cursor — no rows re-processed, no data duplicated
  runExport(job.id).catch((err) => {
    console.error(`[export] resume job ${job.id} failed:`, err.message);
  });

  return NextResponse.json({ message: 'Resume started', id: job.id });
}
