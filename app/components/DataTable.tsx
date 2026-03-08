'use client';


import { useState, useEffect, useCallback, useRef } from 'react';
import { Employee, Filters, PaginatedResponse, ExportProgress } from '@/types';
import ExportPanel from './ExportPanel';
import styles from './DataTable.module.css';

interface FilterOptions {
  departments: string[];
  roles: string[];
  locations: string[];
  statuses: string[];
}

export default function DataTable() {

  const [data, setData] = useState<Employee[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [filterOptions, setFilterOptions] = useState<FilterOptions | null>(null);

  const [filters, setFilters] = useState<Filters>({});
  const [pendingFilters, setPendingFilters] = useState<Filters>({});

  const [exportJob, setExportJob] = useState<ExportProgress | null>(null);
  const [showExport, setShowExport] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    fetch('/api/data', { method: 'POST' })
      .then(r => r.json())
      .then(setFilterOptions);
  }, []);


  const fetchData = useCallback(async (pg: number, f: Filters) => {
    setLoading(true);
    const sp = new URLSearchParams({ page: String(pg) });
    if (f.department) sp.set('department', f.department);
    if (f.role) sp.set('role', f.role);
    if (f.location) sp.set('location', f.location);
    if (f.status) sp.set('status', f.status);
    if (f.salary_min) sp.set('salary_min', String(f.salary_min));
    if (f.salary_max) sp.set('salary_max', String(f.salary_max));
    if (f.search) sp.set('search', f.search);

    try {
      const res: PaginatedResponse = await fetch(`/api/data?${sp}`).then(r => r.json());
      setData(res.data);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(page, filters); }, [page, filters, fetchData]);

  const applyFilters = () => {
    setFilters(pendingFilters);
    setPage(1);
  };

  const clearFilters = () => {
    setPendingFilters({});
    setFilters({});
    setPage(1);
  };

  const updatePending = (key: keyof Filters, value: string) => {
    setPendingFilters(prev => ({ ...prev, [key]: value || undefined }));
  };

  const startExport = async () => {
    setShowExport(true);
    setExportJob(null);

    const res = await fetch('/api/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filters }),
    });
    const job = await res.json();
    setExportJob({ id: job.id, status: job.status, total_rows: job.total_rows, processed_rows: 0, percent: 0 });

    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      const progress: ExportProgress = await fetch(`/api/jobs/${job.id}`).then(r => r.json());
      setExportJob(progress);
      if (progress.status === 'done' || progress.status === 'failed') {
        clearInterval(pollRef.current!);
      }
    }, 800);
  };

  const resumeExport = async (id: string) => {
    await fetch(`/api/jobs/${id}/resume`, { method: 'POST' });

    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      const progress: ExportProgress = await fetch(`/api/jobs/${id}`).then(r => r.json());
      setExportJob(progress);
      if (progress.status === 'done' || progress.status === 'failed') {
        clearInterval(pollRef.current!);
      }
    }, 800);
  };

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  return (
    <div className={styles.shell}>
      {/* ── Header ── */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.logo}>⬡ DATAEXPORT</span>
          <span className={styles.headerSub}>Large Dataset Explorer</span>
        </div>
        <div className={styles.headerRight}>
          <span className={styles.totalBadge}>
            {total.toLocaleString()} rows
          </span>
          <button className={styles.exportBtn} onClick={startExport}>
            ↓ Export CSV
            {activeFilterCount > 0 && (
              <span className={styles.filterCount}>{activeFilterCount} filters</span>
            )}
          </button>
        </div>
      </header>

      {/* ── Filter bar ── */}
      <div className={styles.filterBar}>
        <div className={styles.filterRow}>
          <input
            type="text"
            placeholder="Search name, email, manager…"
            value={pendingFilters.search ?? ''}
            onChange={e => updatePending('search', e.target.value)}
            className={styles.searchInput}
            onKeyDown={e => e.key === 'Enter' && applyFilters()}
          />

          {filterOptions && (<>
            <select value={pendingFilters.department ?? ''} onChange={e => updatePending('department', e.target.value)}>
              <option value="">All Departments</option>
              {filterOptions.departments.map(d => <option key={d}>{d}</option>)}
            </select>

            <select value={pendingFilters.role ?? ''} onChange={e => updatePending('role', e.target.value)}>
              <option value="">All Roles</option>
              {filterOptions.roles.map(r => <option key={r}>{r}</option>)}
            </select>

            <select value={pendingFilters.location ?? ''} onChange={e => updatePending('location', e.target.value)}>
              <option value="">All Locations</option>
              {filterOptions.locations.map(l => <option key={l}>{l}</option>)}
            </select>

            <select value={pendingFilters.status ?? ''} onChange={e => updatePending('status', e.target.value)}>
              <option value="">All Statuses</option>
              {filterOptions.statuses.map(s => <option key={s}>{s}</option>)}
            </select>
          </>)}

          <div className={styles.salaryRange}>
            <input
              type="number"
              placeholder="Salary min"
              value={pendingFilters.salary_min ?? ''}
              onChange={e => updatePending('salary_min', e.target.value)}
            />
            <span className={styles.rangeSep}>—</span>
            <input
              type="number"
              placeholder="Salary max"
              value={pendingFilters.salary_max ?? ''}
              onChange={e => updatePending('salary_max', e.target.value)}
            />
          </div>

          <button className={styles.applyBtn} onClick={applyFilters}>Apply</button>
          {activeFilterCount > 0 && (
            <button className={styles.clearBtn} onClick={clearFilters}>✕ Clear</button>
          )}
        </div>
      </div>

      {/* ── Table ── */}
      <div className={styles.tableWrapper}>
        {loading && <div className={styles.loadingBar}><div className={styles.loadingFill} /></div>}
        <table className={styles.table}>
          <thead>
            <tr>
              {['ID', 'Name', 'Email', 'Department', 'Role', 'Salary', 'Location', 'Status', 'Hire Date', 'Manager'].map(h => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map(row => (
              <tr key={row.id}>
                <td className={styles.mono}>{row.id}</td>
                <td className={styles.nameCell}>{row.name}</td>
                <td className={styles.mono + ' ' + styles.dim}>{row.email}</td>
                <td><span className={styles.tag}>{row.department}</span></td>
                <td>{row.role}</td>
                <td className={styles.mono}>${row.salary.toLocaleString()}</td>
                <td>{row.location}</td>
                <td>
                  <span className={`${styles.status} ${styles['status_' + row.status]}`}>
                    {row.status}
                  </span>
                </td>
                <td className={styles.mono + ' ' + styles.dim}>{row.hire_date}</td>
                <td>{row.manager}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {data.length === 0 && !loading && (
          <div className={styles.empty}>No records match your filters.</div>
        )}
      </div>

      {/* ── Pagination ── */}
      <div className={styles.pagination}>
        <span className={styles.pageInfo}>
          Page <strong>{page}</strong> of <strong>{totalPages}</strong>
          <span className={styles.dim}> · showing {data.length.toLocaleString()} of {total.toLocaleString()} rows</span>
        </span>
        <div className={styles.pageButtons}>
          <button
            className={styles.pageBtn}
            disabled={page <= 1}
            onClick={() => setPage(p => Math.max(1, p - 1))}
          >← Prev</button>
          <button
            className={styles.pageBtn}
            disabled={page >= totalPages}
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
          >Next →</button>
        </div>
      </div>


      {showExport && (
        <ExportPanel
          job={exportJob}
          filters={filters}
          onClose={() => setShowExport(false)}
          onResume={resumeExport}
        />
      )}
    </div>
  );
}
