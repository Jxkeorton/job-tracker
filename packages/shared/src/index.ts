import { z } from 'zod';

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'error']),
  db: z.enum(['ok', 'error']),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export * from './auth';
export * from './common';
export * from './customers';
export * from './sites';
export * from './jobs';
export * from './notes';
export * from './photos';
