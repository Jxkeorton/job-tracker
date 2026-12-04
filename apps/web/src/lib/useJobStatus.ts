import { useMutation, useQueryClient } from '@tanstack/react-query';
import { jobSchema, type JobStatus } from '@job-tracker/shared';
import { useAuth } from '../auth/AuthContext';

/** PATCH /jobs/:id/status, then refresh every job query. Callers can add onMutate etc. */
export function useJobStatus(
  hooks: {
    onMutate?: (v: { id: string; status: JobStatus }) => unknown;
    onError?: (e: Error, v: { id: string; status: JobStatus }, ctx: unknown) => void;
  } = {},
) {
  const { api } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: JobStatus }) =>
      api.request(`/jobs/${id}/status`, jobSchema, { method: 'PATCH', body: { status } }),
    onMutate: hooks.onMutate,
    onError: hooks.onError,
    onSettled: () => qc.invalidateQueries({ queryKey: ['jobs'] }),
  });
}
