import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../../../config/app-config.js';
import { SYNC_JOB_QUEUE, TRIAGE_JOB_QUEUE } from '../../domain/ports/job-queues.port.js';
import { BullMqSyncJobQueue, BullMqTriageJobQueue } from './bullmq-job-queues.js';
import { SYNC_QUEUE, TRIAGE_QUEUE } from './queue-names.js';

const REMOVE_FINISHED_JOBS = { removeOnComplete: true, removeOnFail: true } as const;

/**
 * Everything that talks to Redis for the messages module: the BullMQ connection, the two
 * queues and the producers behind the `TriageJobQueue` / `SyncJobQueue` ports.
 *
 * Job state lives in Postgres, so finished jobs are removed from Redis. That also frees the
 * job id, which is what lets a manual retry queue the same `sync:<id>:<target>` job again.
 */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({ connection: { url: config.redisUrl } }),
    }),
    BullModule.registerQueue(
      {
        name: TRIAGE_QUEUE,
        // LLM failures never fail the job (fallback); these retries cover infrastructure
        // errors such as a database hiccup.
        defaultJobOptions: {
          ...REMOVE_FINISHED_JOBS,
          attempts: 3,
          backoff: { type: 'exponential', delay: 2_000 },
        },
      },
      {
        name: SYNC_QUEUE,
        // One BullMQ attempt: the HTTP retry loop with backoff runs inside the job
        // (SyncIntegration + RetryPolicy), so the two retry layers never multiply.
        defaultJobOptions: { ...REMOVE_FINISHED_JOBS, attempts: 1 },
      },
    ),
  ],
  providers: [
    { provide: TRIAGE_JOB_QUEUE, useClass: BullMqTriageJobQueue },
    { provide: SYNC_JOB_QUEUE, useClass: BullMqSyncJobQueue },
  ],
  exports: [TRIAGE_JOB_QUEUE, SYNC_JOB_QUEUE],
})
export class MessagesQueueModule {}
