import type { JobStatus } from '@job-tracker/shared';
import { statusLabels } from '../lib/forms';

/** Full class names so Tailwind can see them; keep in step with --color-status-* in index.css. */
export const statusBg: Record<JobStatus, string> = {
  enquiry: 'bg-status-enquiry',
  quoted: 'bg-status-quoted',
  booked: 'bg-status-booked',
  in_progress: 'bg-status-in_progress',
  complete: 'bg-status-complete',
  invoiced: 'bg-status-invoiced',
};

export const statusBorder: Record<JobStatus, string> = {
  enquiry: 'border-status-enquiry',
  quoted: 'border-status-quoted',
  booked: 'border-status-booked',
  in_progress: 'border-status-in_progress',
  complete: 'border-status-complete',
  invoiced: 'border-status-invoiced',
};

export function StatusBadge({ status }: { status: JobStatus }) {
  return (
    <span
      className={`inline-block rounded-sm px-2 py-0.5 font-display text-base font-semibold tracking-wide whitespace-nowrap text-white uppercase ${statusBg[status]}`}
    >
      {statusLabels[status]}
    </span>
  );
}
