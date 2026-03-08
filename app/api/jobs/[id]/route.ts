// app/api/jobs/[id]/route.ts
// GET  /api/jobs/:id         — poll export progress
// POST /api/jobs/:id/resume  — resume a failed job

import { NextRequest, NextResponse } from 'next/server';
import { getJob, runExport } from '@/lib/export-engine';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const job = getJob(params.id);
  if (!job) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  return NextResponse.json({
    id: job.id,
    status: job.status,
    total_rows: job.total_rows,
    processed_rows: job.processed_rows,
    percent: job.total_rows > 0
      ? Math.round((job.processed_rows / job.total_rows) * 100)
      : 0,
    error: job.error,
  });
}
