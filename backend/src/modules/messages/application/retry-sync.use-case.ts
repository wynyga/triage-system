import type { SyncTarget } from '@triage/contracts';
import { describeError, MessageNotFoundError, StateConflictError } from '../domain/errors.js';
import { findSync, type Message } from '../domain/message.js';
import type { SyncJobQueue } from '../domain/ports/job-queues.port.js';
import type { MessageRepository } from '../domain/ports/message-repository.port.js';

/** Manual retry from the dashboard: only a `failed` sync goes back to `pending` and is queued. */
export class RetrySync {
  constructor(
    private readonly messages: MessageRepository,
    private readonly syncQueue: SyncJobQueue,
  ) {}

  async execute(messageId: string, target: SyncTarget): Promise<Message> {
    const message = await this.messages.findById(messageId);
    if (!message) {
      throw new MessageNotFoundError(messageId);
    }
    const status = findSync(message, target)?.status ?? null;
    const conflict = new StateConflictError(
      `Only a failed sync can be retried; ${target} sync is ${status ?? 'missing'}`,
    );
    if (status !== 'failed') {
      throw conflict;
    }
    // Compare-and-set, so two clicks at the same time queue the job only once.
    const reset = await this.messages.transitionSync(messageId, target, 'failed', {
      status: 'pending',
      lastError: null,
    });
    if (!reset) {
      throw conflict;
    }
    try {
      await this.syncQueue.enqueueSync({ messageId, target });
    } catch (error) {
      // Without a job, a `pending` sync would never run and could not be retried again
      // (only `failed` syncs can). Put it back so the operator can try once the queue is up.
      await this.messages.transitionSync(messageId, target, 'pending', {
        status: 'failed',
        lastError: `Retry could not be queued: ${describeError(error)}`,
      });
      throw error;
    }

    const updated = await this.messages.findById(messageId);
    if (!updated) {
      throw new MessageNotFoundError(messageId);
    }
    return updated;
  }
}
