import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { HealthResponse } from '@triage/contracts';
import type { Response } from 'express';
import { PrismaService } from '../../shared/database/prisma.service.js';
import { RedisHealthIndicator } from './redis-health.indicator.js';

const CHECK_TIMEOUT_MS = 3_000;

/** Resolves to false when the check fails or takes too long. */
async function check(probe: () => Promise<boolean>): Promise<boolean> {
  const timeout = new Promise<boolean>((resolve) => {
    setTimeout(() => resolve(false), CHECK_TIMEOUT_MS).unref();
  });
  return Promise.race([probe().catch(() => false), timeout]);
}

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisHealthIndicator,
  ) {}

  /** 200 when Postgres and Redis answer, 503 (`degraded`) otherwise. */
  @Get()
  async health(@Res({ passthrough: true }) response: Response): Promise<HealthResponse> {
    const [databaseUp, redisUp] = await Promise.all([
      check(async () => {
        await this.prisma.$queryRaw`SELECT 1`;
        return true;
      }),
      check(() => this.redis.isUp()),
    ]);
    const ok = databaseUp && redisUp;
    response.status(ok ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return {
      status: ok ? 'ok' : 'degraded',
      database: databaseUp ? 'up' : 'down',
      redis: redisUp ? 'up' : 'down',
    };
  }
}
