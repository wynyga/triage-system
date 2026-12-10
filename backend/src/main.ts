import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { InvalidConfigError, loadAppConfig } from './config/app-config.js';

/** Local development reads the repository-root `.env`; containers get real env vars. */
function loadRootEnvFile(): void {
  const envFile = resolve(import.meta.dirname, '../../.env');
  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }
}

async function bootstrap(): Promise<void> {
  loadRootEnvFile();
  // Validated here as well as in ConfigModule, so a bad env prints one clear message
  // instead of a dependency-injection stack trace.
  const config = loadAppConfig(process.env);
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  configureApp(app, config);
  // SIGTERM/SIGINT: stop accepting requests, let workers finish their jobs, close Prisma.
  app.enableShutdownHooks();

  await app.listen(config.port);
  Logger.log(
    `API listening on port ${config.port} (LLM provider: ${config.llm.provider})`,
    'Bootstrap',
  );
}

try {
  await bootstrap();
} catch (error) {
  if (!(error instanceof InvalidConfigError)) {
    throw error;
  }
  console.error(error.message);
  process.exitCode = 1;
}
