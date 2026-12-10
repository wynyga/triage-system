import type { SyncJobQueue, TriageJobQueue } from '../domain/ports/job-queues.port.js';
import type { MessageRepository } from '../domain/ports/message-repository.port.js';

const RECOVERY_BATCH_SIZE = 500;

export interface RecoveredWork {
  /** Messages whose triage was queued again. */
  triage: number;
  /** Syncs of escalated messages that were queued again. */
  syncs: number;
}

/**
 * Queues again the work that Postgres says is unfinished but that may have no job in Redis:
 * the process stopped between a database write and the enqueue, or Redis lost the job.
 *
 * - triage still `pending`
 * - syncs still `pending` for a completed High/Critical triage
 *
 * Safe to run any time: enqueueing is idempotent per job id, so work that is still queued
 * is not added twice.
 */
export class RecoverPendingWork {
  constructor(
    private readonly messages: MessageRepository,
    private readonly triageQueue: TriageJobQueue,
    private readonly syncQueue: SyncJobQueue,
  ) {}

  async execute(): Promise<RecoveredWork> {
    const messageIds = await this.messages.findIdsWithPendingTriage(RECOVERY_BATCH_SIZE);
    for (const id of messageIds) {
      await this.triageQueue.enqueueTriage(id);
    }

    const syncs = await this.messages.findPendingSyncsOfEscalatedMessages(RECOVERY_BATCH_SIZE);
    for (const job of syncs) {
      await this.syncQueue.enqueueSync(job);
    }

    return { triage: messageIds.length, syncs: syncs.length };
  }
}
