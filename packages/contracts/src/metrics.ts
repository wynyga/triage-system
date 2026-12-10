import { z } from 'zod';
import { CATEGORIES, URGENCIES } from './enums.js';

const countsBy = <const T extends readonly [string, ...string[]]>(keys: T) =>
  z.record(z.enum(keys), z.int().nonnegative());

/** Response of `GET /api/metrics/overview`. Every enum key is always present (0 when empty). */
export const metricsOverviewSchema = z.object({
  totalMessages: z.int().nonnegative(),
  /** Messages whose urgency is High or Critical. */
  escalatedCount: z.int().nonnegative(),
  /** Messages still waiting for triage. */
  pendingTriageCount: z.int().nonnegative(),
  /** Sync records whose status is `failed`, across all targets. */
  failedSyncCount: z.int().nonnegative(),
  byCategory: countsBy(CATEGORIES),
  byUrgency: countsBy(URGENCIES),
});
export type MetricsOverview = z.infer<typeof metricsOverviewSchema>;
