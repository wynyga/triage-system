import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { TriageMessage } from '../../application/triage-message.use-case.js';
import { describeError } from '../../domain/errors.js';
import {
  MESSAGE_REPOSITORY,
  type MessageRepository,
} from '../../domain/ports/message-repository.port.js';
import { TRIAGE_QUEUE, type TriageJobData } from './queue-names.js';

@Processor(TRIAGE_QUEUE, { concurrency: 5 })
export class TriageProcessor extends WorkerHost {
  private readonly logger = new Logger(TriageProcessor.name);

  constructor(
    private readonly triageMessage: TriageMessage,
    @Inject(MESSAGE_REPOSITORY) private readonly messages: MessageRepository,
  ) {
    super();
  }

  async process(job: Job<TriageJobData>): Promise<void> {
    const { messageId } = job.data;
    const result = await this.triageMessage.execute(messageId);
    if (result.outcome === 'not_found') {
      this.logger.warn(`Triage skipped: message ${messageId} not found`);
      return;
    }
    if (result.fallbackReason) {
      this.logger.warn(`Triage fallback for ${messageId}: ${result.fallbackReason}`);
    }
    this.logger.log(
      `Triage ${result.outcome} for ${messageId} (source=${result.source}, escalated=${result.escalated})`,
    );
  }

  /** After the last attempt, record the failure so the message does not look pending forever. */
  @OnWorkerEvent('failed')
  async onFailed(job: Job<TriageJobData> | undefined, error: Error): Promise<void> {
    if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) {
      return;
    }
    this.logger.error(`Triage job for ${job.data.messageId} failed: ${error.message}`);
    try {
      await this.messages.failTriage(job.data.messageId, describeError(error));
    } catch (markError) {
      this.logger.error(`Could not mark triage as failed: ${describeError(markError)}`);
    }
  }

  /** Connection problems (e.g. Redis down): one line instead of BullMQ's stack trace dump. */
  @OnWorkerEvent('error')
  onError(error: Error): void {
    this.logger.warn(
      `Triage worker error: ${error.message || ((error as NodeJS.ErrnoException).code ?? error.name)}`,
    );
  }
}
