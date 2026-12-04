import { jobStatusSchema, WORKER_STATUSES, type JobStatus } from '@job-tracker/shared';
import { statusLabels } from '../lib/forms';

/** Status picker. Workers only get the statuses the API lets them set. */
export function StatusSelect({
  value,
  onChange,
  worker = false,
  disabled,
  label = 'Status',
}: {
  value: JobStatus;
  onChange: (s: JobStatus) => void;
  worker?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  const options: readonly JobStatus[] = worker ? WORKER_STATUSES : jobStatusSchema.options;
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(jobStatusSchema.parse(e.target.value))}
    >
      {/* A worker's job may already be in a status they cannot choose (e.g. booked). */}
      {!options.includes(value) && <option value={value}>{statusLabels[value]}</option>}
      {options.map((s) => (
        <option key={s} value={s}>
          {statusLabels[s]}
        </option>
      ))}
    </select>
  );
}
