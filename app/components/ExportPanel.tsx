'use client';


import { ExportProgress, Filters } from '@/types';
import styles from './ExportPanel.module.css';

interface Props {
  job: ExportProgress | null;
  filters: Filters;
  onClose: () => void;
  onResume: (id: string) => void;
}

export default function ExportPanel({ job, filters, onClose, onResume }: Props) {
  const activeFilters = Object.entries(filters).filter(([, v]) => v !== undefined && v !== '');

  const downloadUrl = job?.id ? `/api/export/${job.id}/download` : null;

  return (
    <div className={styles.overlay}>
      <div className={styles.panel}>
        {/* Header */}
        <div className={styles.panelHeader}>
          <span className={styles.panelTitle}>⬡ CSV Export</span>
          <button className={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        {/* Filter summary */}
        <div className={styles.section}>
          <div className={styles.sectionLabel}>APPLIED FILTERS</div>
          {activeFilters.length === 0 ? (
            <div className={styles.dimText}>None — exporting full dataset</div>
          ) : (
            <div className={styles.filterChips}>
              {activeFilters.map(([k, v]) => (
                <span key={k} className={styles.chip}>
                  <span className={styles.chipKey}>{k}</span>
                  <span className={styles.chipVal}>{String(v)}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Progress */}
        <div className={styles.section}>
          <div className={styles.sectionLabel}>EXPORT STATUS</div>

          {!job && (
            <div className={styles.statusRow}>
              <span className={styles.spinner} />
              <span className={styles.dimText}>Initiating export…</span>
            </div>
          )}

          {job && (
            <>
              <div className={styles.statusRow}>
                <StatusDot status={job.status} />
                <span className={styles.statusLabel}>{job.status.toUpperCase()}</span>
                {job.total_rows > 0 && (
                  <span className={styles.dimText}>
                    {job.processed_rows.toLocaleString()} / {job.total_rows.toLocaleString()} rows
                  </span>
                )}
              </div>

              {(job.status === 'processing' || job.status === 'done') && (
                <div className={styles.progressWrap}>
                  <div className={styles.progressBar}>
                    <div
                      className={styles.progressFill}
                      style={{ width: `${job.percent}%` }}
                    />
                  </div>
                  <span className={styles.percent}>{job.percent}%</span>
                </div>
              )}

              {job.status === 'failed' && (
                <div className={styles.errorBox}>
                  <span className={styles.errorLabel}>ERROR</span>
                  {job.error}
                </div>
              )}
            </>
          )}
        </div>


        <div className={styles.section}>
          <div className={styles.sectionLabel}>HOW IT WORKS</div>
          <div className={styles.noteGrid}>
            <Note icon="⟳" title="Cursor pagination" desc="WHERE id > cursor — no OFFSET scans, O(1) per chunk regardless of dataset size" />
            <Note icon="⬡" title="5k row chunks" desc="DB reads in batches with inter-chunk delay to protect concurrent traffic" />
            <Note icon="↺" title="Resumable" desc="Cursor persisted after each chunk — server restarts don't lose progress" />
            <Note icon="⇲" title="Streaming" desc="Browser receives CSV as it's written — download starts immediately" />
          </div>
        </div>

        {/* Actions */}
        <div className={styles.actions}>
          {job?.status === 'failed' && (
            <button className={styles.resumeBtn} onClick={() => onResume(job.id)}>
              ↺ Resume Export
            </button>
          )}

          {job?.status === 'done' && downloadUrl && (
            <a className={styles.downloadBtn} href={downloadUrl} download>
              ↓ Download CSV
            </a>
          )}

          {job?.status === 'processing' && downloadUrl && (
            <a className={styles.downloadBtnStreaming} href={downloadUrl} download>
              ↓ Download (streaming)
            </a>
          )}

          <button className={styles.cancelBtn} onClick={onClose}>
            {job?.status === 'done' || job?.status === 'failed' ? 'Close' : 'Cancel'}
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusDot({ status }: { status: string }) {
  const colorMap: Record<string, string> = {
    queued: 'var(--text-dim)',
    processing: 'var(--yellow)',
    done: 'var(--accent)',
    failed: 'var(--red)',
    cancelled: 'var(--text-dim)',
  };
  return (
    <span
      style={{
        display: 'inline-block',
        width: 7,
        height: 7,
        borderRadius: '50%',
        background: colorMap[status] ?? 'var(--text-dim)',
        boxShadow: status === 'processing' ? `0 0 6px ${colorMap.processing}` : undefined,
      }}
    />
  );
}

function Note({ icon, title, desc }: { icon: string; title: string; desc: string }) {
  return (
    <div className={styles.note}>
      <span className={styles.noteIcon}>{icon}</span>
      <div>
        <div className={styles.noteTitle}>{title}</div>
        <div className={styles.noteDesc}>{desc}</div>
      </div>
    </div>
  );
}
