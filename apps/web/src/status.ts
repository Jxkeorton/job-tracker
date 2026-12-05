import { healthResponseSchema, type HealthResponse } from '@job-tracker/shared';
import { API_URL } from './config';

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
