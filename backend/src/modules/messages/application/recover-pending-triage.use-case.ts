import type { TriageJobQueue } from '../domain/ports/job-queues.port.js';
import type { MessageRepository } from '../domain/ports/message-repository.port.js';

const RECOVERY_BATCH_SIZE = 500;

/** Queues triage again for messages still pending. Safe to run any time: enqueue is idempotent. */
export class RecoverPendingTriage {
  constructor(
    private readonly messages: MessageRepository,
    private readonly triageQueue: TriageJobQueue,
  ) {}

  async execute(): Promise<number> {
    const ids = await this.messages.findIdsWithPendingTriage(RECOVERY_BATCH_SIZE);
    for (const id of ids) {
      await this.triageQueue.enqueueTriage(id);
    }
    return ids.length;
  }
}
