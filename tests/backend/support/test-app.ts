import { fileURLToPath } from 'node:url';
import { Module, type INestApplication, type Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { APP_CONFIG, type AppConfig } from '../../../backend/src/config/app-config.js';
import {
  SYNC_JOB_QUEUE,
  TRIAGE_JOB_QUEUE,
} from '../../../backend/src/modules/messages/domain/ports/job-queues.port.js';
import { MESSAGE_REPOSITORY } from '../../../backend/src/modules/messages/domain/ports/message-repository.port.js';
import { FakeSyncJobQueue, FakeTriageJobQueue } from './fakes.js';
import { InMemoryMessageRepository } from './in-memory-message-repository.js';

/** Values only need to be valid: nothing connects to them (repository and queues are fakes). */
const TEST_ENV = {
  DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
  REDIS_URL: 'redis://localhost:6379',
  NOTION_API_URL: 'http://localhost:4000/notion',
  WHATSAPP_API_URL: 'http://localhost:4000/whatsapp',
  LLM_PROVIDER: 'mock',
};

/**
 * The Nest modules are loaded through non-literal specifiers on purpose. `tests/tsconfig.json`
 * (shared, frozen) has no `experimentalDecorators`, so if the test program imported the
 * decorated backend sources statically, `pnpm typecheck` would check them under TC39
 * decorator rules and fail. Vitest still compiles them with SWC and decorator metadata.
 * Requested fix (docs/agents/BACKEND_LOG.md): enable the two decorator options in
 * tests/tsconfig.json, then turn these back into static imports.
 */
const BACKEND_SRC = new URL('../../../backend/src/', import.meta.url);

async function loadBackend() {
  const load = (path: string): Promise<Record<string, unknown>> =>
    import(fileURLToPath(new URL(path, BACKEND_SRC)));
  const [appModule, appSetup, queueModule] = await Promise.all([
    load('app.module.ts'),
    load('app.setup.ts'),
    load('modules/messages/infrastructure/queue/messages-queue.module.ts'),
  ]);
  return {
    AppModule: appModule.AppModule as Type,
    configureApp: appSetup.configureApp as (app: INestApplication, config: AppConfig) => void,
    MessagesQueueModule: queueModule.MessagesQueueModule as Type,
  };
}

export interface TestApp {
  app: INestApplication;
  repository: InMemoryMessageRepository;
  triageQueue: FakeTriageJobQueue;
  syncQueue: FakeSyncJobQueue;
}

/**
 * Boots the real AppModule over HTTP without Redis or Postgres: the BullMQ module is swapped
 * for in-memory producers (so no worker starts) and the repository for an in-memory one.
 * Controllers, pipes, the signature guard, the exception filter and the use cases are real.
 */
export async function createTestApp(
  options: { env?: Record<string, string>; repository?: InMemoryMessageRepository } = {},
): Promise<TestApp> {
  const { AppModule, configureApp, MessagesQueueModule } = await loadBackend();
  const repository = options.repository ?? new InMemoryMessageRepository();
  const triageQueue = new FakeTriageJobQueue();
  const syncQueue = new FakeSyncJobQueue();

  class FakeQueueModule {}
  // Decorator applied as a call: test files are compiled without decorator syntax.
  Module({
    providers: [
      { provide: TRIAGE_JOB_QUEUE, useValue: triageQueue },
      { provide: SYNC_JOB_QUEUE, useValue: syncQueue },
    ],
    exports: [TRIAGE_JOB_QUEUE, SYNC_JOB_QUEUE],
  })(FakeQueueModule);

  Object.assign(process.env, TEST_ENV, options.env);
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideModule(MessagesQueueModule)
    .useModule(FakeQueueModule)
    .overrideProvider(MESSAGE_REPOSITORY)
    .useValue(repository)
    .compile();

  const app = moduleRef.createNestApplication({ rawBody: true, logger: false });
  configureApp(app, app.get<AppConfig>(APP_CONFIG));
  await app.init();
  return { app, repository, triageQueue, syncQueue };
}
