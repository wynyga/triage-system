import { Injectable } from '@nestjs/common';
import type { Category, Urgency } from '@triage/contracts';
import { categoryFromDb } from '../../../shared/database/enum-mapping.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import type { MetricsCounts, MetricsReader } from '../domain/metrics-reader.port.js';

@Injectable()
export class PrismaMetricsReader implements MetricsReader {
  constructor(private readonly prisma: PrismaService) {}

  async readCounts(): Promise<MetricsCounts> {
    const triaged = { status: { not: 'pending' } } as const;
    const [totalMessages, pendingTriageCount, failedSyncCount, categories, urgencies] =
      await this.prisma.$transaction([
        this.prisma.message.count(),
        this.prisma.triageResult.count({ where: { status: 'pending' } }),
        this.prisma.integrationSync.count({ where: { status: 'failed' } }),
        this.prisma.triageResult.groupBy({
          by: ['category'],
          where: triaged,
          _count: { _all: true },
          orderBy: { category: 'asc' },
        }),
        this.prisma.triageResult.groupBy({
          by: ['urgency'],
          where: triaged,
          _count: { _all: true },
          orderBy: { urgency: 'asc' },
        }),
      ]);

    const byCategory: Partial<Record<Category, number>> = {};
    for (const row of categories) {
      if (row.category) {
        byCategory[categoryFromDb(row.category)] = row._count._all;
      }
    }
    const byUrgency: Partial<Record<Urgency, number>> = {};
    for (const row of urgencies) {
      if (row.urgency) {
        byUrgency[row.urgency] = row._count._all;
      }
    }
    return { totalMessages, pendingTriageCount, failedSyncCount, byCategory, byUrgency };
  }
}
