import type { INestApplication } from '@nestjs/common';
import { API_PREFIX } from '@triage/contracts';
import type { AppConfig } from './config/app-config.js';
import { ApiExceptionFilter } from './shared/errors/api-exception.filter.js';

/**
 * HTTP setup shared by `main.ts` and the e2e tests, so tests exercise the same pipeline.
 * The app must be created with `rawBody: true` (needed for the webhook signature).
 */
export function configureApp(app: INestApplication, config: AppConfig): void {
  app.setGlobalPrefix(API_PREFIX.replace(/^\//, ''));
  app.enableCors({ origin: config.corsOrigins });
  app.useGlobalFilters(new ApiExceptionFilter());
}
