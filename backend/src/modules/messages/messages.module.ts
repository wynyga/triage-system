import { Module, Provider } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import { RetryPolicy } from '../../shared/retry/retry-policy.js';
import { GetMessage } from './application/get-message.use-case.js';
import { ListMessages } from './application/list-messages.use-case.js';
import { OverrideCategory } from './application/override-category.use-case.js';
import { ReceiveIncomingMessage } from './application/receive-incoming-message.use-case.js';
import { RecoverPendingWork } from './application/recover-pending-work.use-case.js';
import { RetrySync } from './application/retry-sync.use-case.js';
import { SyncIntegration } from './application/sync-integration.use-case.js';
import { TriageMessage } from './application/triage-message.use-case.js';
import {
  CUSTOMER_REPLY_GATEWAY,
  INCIDENT_TICKET_GATEWAY,
} from './domain/ports/integration-gateways.port.js';
import { SYNC_JOB_QUEUE, TRIAGE_JOB_QUEUE } from './domain/ports/job-queues.port.js';
import { MESSAGE_REPOSITORY } from './domain/ports/message-repository.port.js';
import { RETRY_EXECUTOR } from './domain/ports/retry-executor.port.js';
import { TRIAGE_CLASSIFIER } from './domain/ports/triage-classifier.port.js';
import { NotionHttpGateway } from './infrastructure/integrations/notion-http.gateway.js';
import { WhatsAppHttpGateway } from './infrastructure/integrations/whatsapp-http.gateway.js';
import { createLlmProvider } from './infrastructure/llm/llm-provider.factory.js';
import { LlmTriageClassifier } from './infrastructure/llm/llm-triage-classifier.js';
import { PrismaMessageRepository } from './infrastructure/persistence/prisma-message.repository.js';
import { MessagesQueueModule } from './infrastructure/queue/messages-queue.module.js';
import { PendingWorkRecovery } from './infrastructure/queue/pending-work-recovery.js';
import { SyncProcessor } from './infrastructure/queue/sync.processor.js';
import { TriageProcessor } from './infrastructure/queue/triage.processor.js';
import { MessagesController } from './presentation/messages.controller.js';
import { WebhookController } from './presentation/webhook.controller.js';
import { WebhookSignatureGuard } from './presentation/webhook-signature.guard.js';

/** Upper bound for one wait between delivery attempts, including a server's Retry-After. */
const MAX_RETRY_DELAY_MS = 30_000;

/** Ports -> adapters. Use cases are plain classes, built here from their ports. */
const adapters: Provider[] = [
  { provide: MESSAGE_REPOSITORY, useClass: PrismaMessageRepository },
  {
    provide: TRIAGE_CLASSIFIER,
    inject: [APP_CONFIG],
    useFactory: (config: AppConfig) => new LlmTriageClassifier(createLlmProvider(config.llm)),
  },
  {
    provide: INCIDENT_TICKET_GATEWAY,
    inject: [APP_CONFIG],
    useFactory: ({ integrations }: AppConfig) =>
      new NotionHttpGateway(integrations.notionApiUrl, integrations.timeoutMs),
  },
  {
    provide: CUSTOMER_REPLY_GATEWAY,
    inject: [APP_CONFIG],
    useFactory: ({ integrations }: AppConfig) =>
      new WhatsAppHttpGateway(integrations.whatsappApiUrl, integrations.timeoutMs),
  },
  {
    provide: RETRY_EXECUTOR,
    inject: [APP_CONFIG],
    useFactory: ({ integrations }: AppConfig) =>
      new RetryPolicy({
        maxAttempts: integrations.maxAttempts,
        baseDelayMs: integrations.backoffBaseMs,
        maxDelayMs: MAX_RETRY_DELAY_MS,
      }),
  },
];

const useCases: Provider[] = [
  {
    provide: ReceiveIncomingMessage,
    inject: [MESSAGE_REPOSITORY, TRIAGE_JOB_QUEUE],
    useFactory: (...deps: ConstructorParameters<typeof ReceiveIncomingMessage>) =>
      new ReceiveIncomingMessage(...deps),
  },
  {
    provide: TriageMessage,
    inject: [MESSAGE_REPOSITORY, TRIAGE_CLASSIFIER, SYNC_JOB_QUEUE],
    useFactory: (...deps: ConstructorParameters<typeof TriageMessage>) =>
      new TriageMessage(...deps),
  },
  {
    provide: SyncIntegration,
    inject: [MESSAGE_REPOSITORY, INCIDENT_TICKET_GATEWAY, CUSTOMER_REPLY_GATEWAY, RETRY_EXECUTOR],
    useFactory: (...deps: ConstructorParameters<typeof SyncIntegration>) =>
      new SyncIntegration(...deps),
  },
  {
    provide: OverrideCategory,
    inject: [MESSAGE_REPOSITORY],
    useFactory: (messages: ConstructorParameters<typeof OverrideCategory>[0]) =>
      new OverrideCategory(messages),
  },
  {
    provide: RetrySync,
    inject: [MESSAGE_REPOSITORY, SYNC_JOB_QUEUE],
    useFactory: (...deps: ConstructorParameters<typeof RetrySync>) => new RetrySync(...deps),
  },
  {
    provide: ListMessages,
    inject: [MESSAGE_REPOSITORY],
    useFactory: (...deps: ConstructorParameters<typeof ListMessages>) => new ListMessages(...deps),
  },
  {
    provide: GetMessage,
    inject: [MESSAGE_REPOSITORY],
    useFactory: (...deps: ConstructorParameters<typeof GetMessage>) => new GetMessage(...deps),
  },
  {
    provide: RecoverPendingWork,
    inject: [MESSAGE_REPOSITORY, TRIAGE_JOB_QUEUE, SYNC_JOB_QUEUE],
    useFactory: (...deps: ConstructorParameters<typeof RecoverPendingWork>) =>
      new RecoverPendingWork(...deps),
  },
];

@Module({
  imports: [MessagesQueueModule],
  controllers: [WebhookController, MessagesController],
  providers: [
    ...adapters,
    ...useCases,
    WebhookSignatureGuard,
    TriageProcessor,
    SyncProcessor,
    PendingWorkRecovery,
  ],
})
export class MessagesModule {}
