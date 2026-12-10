import { Controller, Get } from '@nestjs/common';
import type { MetricsOverview } from '@triage/contracts';
import { GetMetricsOverview } from '../application/get-metrics-overview.use-case.js';

@Controller('metrics')
export class MetricsController {
  constructor(private readonly getMetricsOverview: GetMetricsOverview) {}

  @Get('overview')
  overview(): Promise<MetricsOverview> {
    return this.getMetricsOverview.execute();
  }
}
