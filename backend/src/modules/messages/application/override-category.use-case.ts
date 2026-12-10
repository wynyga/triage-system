import type { Category } from '@triage/contracts';
import { MessageNotFoundError, StateConflictError } from '../domain/errors.js';
import type { Message } from '../domain/message.js';
import type { MessageRepository } from '../domain/ports/message-repository.port.js';

/**
 * Operator correction from the dashboard. Changes only the category, marks the source as
 * `manual`; it does not re-run the LLM and does not trigger syncs again.
 */
export class OverrideCategory {
  constructor(
    private readonly messages: MessageRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(messageId: string, category: Category): Promise<Message> {
    const message = await this.messages.findById(messageId);
    if (!message) {
      throw new MessageNotFoundError(messageId);
    }
    if (message.triage.status === 'pending') {
      throw new StateConflictError('Triage is still pending; try again once it completes');
    }
    // Conditional update: guards against a concurrent change of the triage state.
    if (!(await this.messages.overrideCategory(messageId, category, this.now()))) {
      throw new StateConflictError('Triage is still pending; try again once it completes');
    }
    return this.reload(messageId);
  }

  private async reload(messageId: string): Promise<Message> {
    const message = await this.messages.findById(messageId);
    if (!message) {
      throw new MessageNotFoundError(messageId);
    }
    return message;
  }
}
