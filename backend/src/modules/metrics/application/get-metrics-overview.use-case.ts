import {
  CATEGORIES,
  ESCALATION_URGENCIES,
  URGENCIES,
  type Category,
  type MetricsOverview,
  type Urgency,
} from '@triage/contracts';
import type { MetricsReader } from '../domain/metrics-reader.port.js';

/** Dashboard counters. Every enum key is present (0 when empty), as the contract requires. */
export class GetMetricsOverview {
  constructor(private readonly reader: MetricsReader) {}

  async execute(): Promise<MetricsOverview> {
    const counts = await this.reader.readCounts();
    const byCategory = fillKeys(CATEGORIES, counts.byCategory);
    const byUrgency = fillKeys(URGENCIES, counts.byUrgency);
    return {
      totalMessages: counts.totalMessages,
      escalatedCount: ESCALATION_URGENCIES.reduce((sum, urgency) => sum + byUrgency[urgency], 0),
      pendingTriageCount: counts.pendingTriageCount,
      failedSyncCount: counts.failedSyncCount,
      byCategory,
      byUrgency,
    };
  }
}

function fillKeys<K extends Category | Urgency>(
  keys: readonly K[],
  counts: Partial<Record<K, number>>,
): Record<K, number> {
  return Object.fromEntries(keys.map((key) => [key, counts[key] ?? 0])) as Record<K, number>;
}
