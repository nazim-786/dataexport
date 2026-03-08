// types/index.ts

export interface Employee {
  id: number;
  name: string;
  email: string;
  department: string;
  role: string;
  salary: number;
  location: string;
  status: 'active' | 'inactive' | 'on_leave';
  hire_date: string;
  manager: string;
}

export interface Filters {
  department?: string;
  role?: string;
  location?: string;
  status?: string;
  salary_min?: number;
  salary_max?: number;
  search?: string;
}

export interface PaginatedResponse {
  data: Employee[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type ExportStatus = 'queued' | 'processing' | 'done' | 'failed' | 'cancelled';

export interface ExportJob {
  id: string;
  status: ExportStatus;
  filters: Filters;
  total_rows: number;
  processed_rows: number;
  cursor: number;          // last processed row id — enables resumption
  chunk_size: number;
  created_at: string;
  updated_at: string;
  error?: string;
  file_path?: string;
}

export interface ExportProgress {
  id: string;
  status: ExportStatus;
  total_rows: number;
  processed_rows: number;
  percent: number;
  error?: string;
}
