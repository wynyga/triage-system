import { metricsOverviewSchema, type MetricsOverview } from '@triage/contracts';
import { apiRequest } from './client';

export function getMetricsOverview(signal?: AbortSignal): Promise<MetricsOverview> {
  return apiRequest('/metrics/overview', { schema: metricsOverviewSchema, signal });
}
