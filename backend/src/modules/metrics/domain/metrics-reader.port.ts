import type { Category, Urgency } from '@triage/contracts';

export const METRICS_READER = Symbol('MetricsReader');

/** Raw counts; missing enum keys simply mean zero. */
export interface MetricsCounts {
  totalMessages: number;
  pendingTriageCount: number;
  failedSyncCount: number;
  /** Only triaged messages (not pending). */
  byCategory: Partial<Record<Category, number>>;
  /** Only triaged messages (not pending). */
  byUrgency: Partial<Record<Urgency, number>>;
}

export interface MetricsReader {
  readCounts(): Promise<MetricsCounts>;
}
