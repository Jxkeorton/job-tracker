import type { ReactNode } from 'react';
import { jobStatusSchema } from '@job-tracker/shared';
import { statusLabels } from '../lib/forms';
import { useStaff } from '../lib/useStaff';

interface Props {
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  /** The board always shows every status, so it hides the status filter. */
  showStatus?: boolean;
}

/** Status, assignee and date-range filters. Values live in the URL via useListParams. */
export function JobFilters({ values, onChange, showStatus = true }: Props) {
  const staff = useStaff();
  const set = (key: string) => (e: { target: { value: string } }) => onChange(key, e.target.value);
  return (
    <div className="my-4 flex flex-wrap items-end gap-3">
      {showStatus && (
        <Labelled text="Status">
          <select value={values.status ?? ''} onChange={set('status')}>
            <option value="">All</option>
            {jobStatusSchema.options.map((s) => (
              <option key={s} value={s}>
                {statusLabels[s]}
              </option>
            ))}
          </select>
        </Labelled>
      )}
      <Labelled text="Assignee">
        <select value={values.assigneeId ?? ''} onChange={set('assigneeId')}>
          <option value="">Anyone</option>
          {staff.data?.users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </Labelled>
      <Labelled text="From">
        <input type="date" className="w-auto" value={values.from ?? ''} onChange={set('from')} />
      </Labelled>
      <Labelled text="To">
        <input type="date" className="w-auto" value={values.to ?? ''} onChange={set('to')} />
      </Labelled>
      {(values.status || values.assigneeId || values.from || values.to) && (
        <button
          type="button"
          onClick={() => {
            for (const k of ['status', 'assigneeId', 'from', 'to']) onChange(k, '');
          }}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}

function Labelled({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm font-semibold tracking-wide uppercase">
      {text}
      {children}
    </label>
  );
}
