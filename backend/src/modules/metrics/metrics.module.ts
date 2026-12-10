import { Module } from '@nestjs/common';
import { GetMetricsOverview } from './application/get-metrics-overview.use-case.js';
import { METRICS_READER, type MetricsReader } from './domain/metrics-reader.port.js';
import { PrismaMetricsReader } from './infrastructure/prisma-metrics.reader.js';
import { MetricsController } from './presentation/metrics.controller.js';

@Module({
  controllers: [MetricsController],
  providers: [
    { provide: METRICS_READER, useClass: PrismaMetricsReader },
    {
      provide: GetMetricsOverview,
      inject: [METRICS_READER],
      useFactory: (reader: MetricsReader) => new GetMetricsOverview(reader),
    },
  ],
})
export class MetricsModule {}
