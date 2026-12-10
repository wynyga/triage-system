import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { SyncIntegration } from '../../application/sync-integration.use-case.js';
import { describeError } from '../../domain/errors.js';
import type { SyncJob } from '../../domain/ports/job-queues.port.js';
import {
  MESSAGE_REPOSITORY,
  type MessageRepository,
} from '../../domain/ports/message-repository.port.js';
import { SYNC_QUEUE } from './queue-names.js';

@Processor(SYNC_QUEUE, { concurrency: 5 })
export class SyncProcessor extends WorkerHost {
  private readonly logger = new Logger(SyncProcessor.name);

  constructor(
    private readonly syncIntegration: SyncIntegration,
    @Inject(MESSAGE_REPOSITORY) private readonly messages: MessageRepository,
  ) {
    super();
  }

  async process(job: Job<SyncJob>): Promise<void> {
    const { messageId, target } = job.data;
    const result = await this.syncIntegration.execute(job.data);
    switch (result.outcome) {
      case 'success':
        this.logger.log(
          `Sync ${target} for ${messageId} succeeded after ${result.attempts} attempt(s)`,
        );
        break;
      case 'failed':
        this.logger.warn(
          `Sync ${target} for ${messageId} failed after ${result.attempts} attempt(s): ${result.lastError}`,
        );
        break;
      case 'not_pending':
        this.logger.log(`Sync ${target} for ${messageId} skipped: status is ${result.status}`);
        break;
      case 'not_found':
        this.logger.warn(`Sync ${target} skipped: message ${messageId} not found`);
        break;
    }
  }

  /**
   * Delivery errors never fail the job (the use case records them). This handles the rest,
   * e.g. the database being down: the sync becomes `failed`, so an operator can retry it.
   */
  @OnWorkerEvent('failed')
  async onFailed(job: Job<SyncJob> | undefined, error: Error): Promise<void> {
    if (!job) {
      return;
    }
    const { messageId, target } = job.data;
    this.logger.error(`Sync job ${target} for ${messageId} crashed: ${error.message}`);
    try {
      await this.messages.transitionSync(messageId, target, 'pending', {
        status: 'failed',
        lastError: describeError(error),
      });
    } catch (markError) {
      this.logger.error(`Could not mark sync as failed: ${describeError(markError)}`);
    }
  }

  /** Connection problems (e.g. Redis down): one line instead of BullMQ's stack trace dump. */
  @OnWorkerEvent('error')
  onError(error: Error): void {
    this.logger.warn(
      `Sync worker error: ${error.message || ((error as NodeJS.ErrnoException).code ?? error.name)}`,
    );
  }
}
