import { z } from 'zod';

const dependencyStatus = z.enum(['up', 'down']);

/** Response of `GET /api/health`: HTTP 200 when everything is up, 503 otherwise. */
export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  database: dependencyStatus,
  redis: dependencyStatus,
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
