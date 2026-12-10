import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import type {
  EnqueueOptions,
  SyncJob,
  SyncJobQueue,
  TriageJobQueue,
} from '../../domain/ports/job-queues.port.js';
import {
  SYNC_QUEUE,
  TRIAGE_QUEUE,
  syncJobId,
  triageJobId,
  type TriageJobData,
} from './queue-names.js';

/** Producer for the `triage` queue. The job id makes enqueueing idempotent. */
@Injectable()
export class BullMqTriageJobQueue implements TriageJobQueue {
  constructor(@InjectQueue(TRIAGE_QUEUE) private readonly queue: Queue<TriageJobData>) {}

  async enqueueTriage(messageId: string): Promise<void> {
    await this.queue.add('triage', { messageId }, { jobId: triageJobId(messageId) });
  }
}

/** Producer for the `sync` queue: one job per message and target. */
@Injectable()
export class BullMqSyncJobQueue implements SyncJobQueue {
  constructor(@InjectQueue(SYNC_QUEUE) private readonly queue: Queue<SyncJob>) {}

  async enqueueSync(job: SyncJob, options: EnqueueOptions = {}): Promise<void> {
    await this.queue.add(`sync-${job.target}`, job, {
      jobId: syncJobId(job.messageId, job.target),
      delay: options.delayMs,
    });
  }
}
