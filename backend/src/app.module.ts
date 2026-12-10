import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MessagesModule } from './modules/messages/messages.module.js';
import { MetricsModule } from './modules/metrics/metrics.module.js';
import { DatabaseModule } from './shared/database/database.module.js';

@Module({
  imports: [ConfigModule, DatabaseModule, MessagesModule, MetricsModule, HealthModule],
})
export class AppModule {}
