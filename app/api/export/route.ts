// app/api/export/route.ts
// POST /api/export   — create a new export job and start it asynchronously

import { NextRequest, NextResponse } from 'next/server';
import { createJob, runExport } from '@/lib/export-engine';
import { Filters } from '@/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const filters: Filters = body.filters ?? {};

    // Create the job record synchronously (so we can return the job ID immediately)
    const job = createJob(filters);

    // Fire-and-forget: run the export in the background.
    // Next.js API routes run in Node.js; the async work continues after we respond.
    // In production you'd use a proper queue (Bull, pg-boss, etc.) — but for this
    // self-contained demo, background async is sufficient and requires no extra infra.
    runExport(job.id).catch((err) => {
      console.error(`[export] job ${job.id} failed:`, err.message);
    });

    return NextResponse.json(job, { status: 202 });  // 202 Accepted
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
