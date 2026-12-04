import type { JobBoard, JobStatus } from '@job-tracker/shared';

/** Local calendar date as YYYY-MM-DD (not UTC, so "today" matches the worker's clock). */
export function todayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

/**
 * Optimistic move: takes the card out of its column and puts it at the top of the target.
 * Returns the same object when nothing changes (unknown job, or already in that column).
 */
export function moveJob(board: JobBoard, jobId: string, to: JobStatus): JobBoard {
  const from = board.columns.find((c) => c.items.some((j) => j.id === jobId));
  const job = from?.items.find((j) => j.id === jobId);
  if (!from || !job || from.status === to) return board;
  const moved = { ...job, status: to };
  return {
    columns: board.columns.map((c) => {
      if (c.status === from.status) {
        return { ...c, total: c.total - 1, items: c.items.filter((j) => j.id !== jobId) };
      }
      if (c.status === to) return { ...c, total: c.total + 1, items: [moved, ...c.items] };
      return c;
    }),
  };
}
