import { healthResponseSchema, type HealthResponse } from '@job-tracker/shared';

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_URL}/health`);
  // A 503 still carries a valid body describing which part is down.
  return healthResponseSchema.parse(await res.json());
}

export function statusLabel(health: HealthResponse | undefined, failed: boolean): string {
  if (failed) return 'API unreachable';
  if (!health) return 'Checking API…';
  return health.status === 'ok' ? 'API healthy' : 'API unhealthy (database down)';
}
