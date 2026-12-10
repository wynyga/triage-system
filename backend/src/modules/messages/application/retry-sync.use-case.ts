import type { SyncTarget } from '@triage/contracts';
import { MessageNotFoundError, StateConflictError } from '../domain/errors.js';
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
    await this.syncQueue.enqueueSync({ messageId, target });

    const updated = await this.messages.findById(messageId);
    if (!updated) {
      throw new MessageNotFoundError(messageId);
    }
    return updated;
  }
}
