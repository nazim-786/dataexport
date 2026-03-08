// app/api/export/[id]/download/route.ts
// GET /api/export/:id/download
//
// Streams the CSV file to the browser. Supports two modes:
//
//   1. Export DONE   — streams with Content-Length so browser shows progress
//   2. Export PROCESSING — streams live as chunks are written (tail-follow)
//      This lets the user start downloading before the export finishes,
//      which minimises perceived latency for large datasets.

import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { getJob, EXPORTS_DIR } from '@/lib/export-engine';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const job = getJob(params.id);

  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 });
  }

  if (job.status === 'failed') {
    return NextResponse.json(
      { error: 'Export failed: ' + job.error },
      { status: 500 }
    );
  }

  if (job.status === 'queued') {
    return NextResponse.json({ error: 'Export not started yet' }, { status: 425 });
  }

  const filePath = path.join(EXPORTS_DIR, `${job.id}.csv`);

  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: 'File not ready' }, { status: 404 });
  }

  const filename = `export-${job.id.slice(0, 8)}.csv`;

  if (job.status === 'done') {
    // ── Completed export: stream entire file with Content-Length ──────────
    const stat = fs.statSync(filePath);
    const fileStream = fs.createReadStream(filePath);
    const webStream = new ReadableStream({
      start(controller) {
        fileStream.on('data', (chunk) => controller.enqueue(chunk));
        fileStream.on('end', () => controller.close());
        fileStream.on('error', (err) => controller.error(err));
      },
    });

    return new NextResponse(webStream, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(stat.size),
        'Cache-Control': 'no-store',
      },
    });
  }

  // ── In-progress export: live-stream as file grows ─────────────────────
  // We read available bytes, then poll every 200ms for new data.
  // The browser receives CSV incrementally and can even parse rows as they
  // arrive if using a streaming parser on the client.
  const POLL_INTERVAL_MS = 200;

  const liveStream = new ReadableStream({
    async start(controller) {
      let offset = 0;

      const poll = async () => {
        const currentJob = getJob(job.id)!;

        // Read whatever bytes are available since last read
        const stat = fs.existsSync(filePath) ? fs.statSync(filePath) : null;
        if (stat && stat.size > offset) {
          const buf = Buffer.allocUnsafe(stat.size - offset);
          const fd = fs.openSync(filePath, 'r');
          fs.readSync(fd, buf, 0, buf.length, offset);
          fs.closeSync(fd);
          offset = stat.size;
          controller.enqueue(buf);
        }

        if (currentJob.status === 'done') {
          controller.close();
          return;
        }

        if (currentJob.status === 'failed') {
          controller.error(new Error(currentJob.error ?? 'Export failed'));
          return;
        }

        // Not done yet — schedule next poll
        await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
        await poll();
      };

      try {
        await poll();
      } catch (err) {
        controller.error(err);
      }
    },
  });

  return new NextResponse(liveStream, {
    headers: {
      'Content-Type': 'text/csv',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Transfer-Encoding': 'chunked',
      'Cache-Control': 'no-store',
      'X-Export-Status': 'streaming',
    },
  });
}
