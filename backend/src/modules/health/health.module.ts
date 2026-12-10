import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { RedisHealthIndicator } from './redis-health.indicator.js';

@Module({
  controllers: [HealthController],
  providers: [RedisHealthIndicator],
})
export class HealthModule {}
