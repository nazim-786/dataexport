// lib/query-builder.ts
// Builds parameterised WHERE clauses from a Filters object.
// Never interpolates user input directly — all values go through SQLite binding.

import { Filters } from '@/types';

export interface WhereClause {
  sql: string;              // e.g. "WHERE department = ? AND salary >= ?"
  params: (string | number)[];
}

export function buildWhereClause(filters: Filters): WhereClause {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (filters.department) {
    conditions.push('department = ?');
    params.push(filters.department);
  }

  if (filters.role) {
    conditions.push('role = ?');
    params.push(filters.role);
  }

  if (filters.location) {
    conditions.push('location = ?');
    params.push(filters.location);
  }

  if (filters.status) {
    conditions.push('status = ?');
    params.push(filters.status);
  }

  if (filters.salary_min !== undefined) {
    conditions.push('salary >= ?');
    params.push(filters.salary_min);
  }

  if (filters.salary_max !== undefined) {
    conditions.push('salary <= ?');
    params.push(filters.salary_max);
  }

  if (filters.search) {
    // Full-text-style LIKE search across name, email, manager
    conditions.push('(name LIKE ? OR email LIKE ? OR manager LIKE ?)');
    const term = `%${filters.search}%`;
    params.push(term, term, term);
  }

  const sql = conditions.length > 0
    ? 'WHERE ' + conditions.join(' AND ')
    : '';

  return { sql, params };
}
