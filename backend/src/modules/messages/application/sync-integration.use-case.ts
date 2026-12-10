import type { SyncTarget } from '@triage/contracts';
import { buildAutoReplyText } from '../domain/auto-reply.js';
import { describeError } from '../domain/errors.js';
import { findSync, type Message } from '../domain/message.js';
import type {
  CustomerReplyGateway,
  DeliveryReceipt,
  IncidentTicketGateway,
} from '../domain/ports/integration-gateways.port.js';
import type { SyncJob } from '../domain/ports/job-queues.port.js';
import type { MessageRepository } from '../domain/ports/message-repository.port.js';
import type { RetryExecutor } from '../domain/ports/retry-executor.port.js';

export type SyncIntegrationResult =
  | { outcome: 'not_found' }
  | { outcome: 'not_pending'; status: string | null }
  | { outcome: 'success'; attempts: number; externalRef: string }
  | { outcome: 'failed'; attempts: number; lastError: string };

/**
 * Delivers one message to one third party (one target per job).
 *
 * Only a `pending` sync is processed, so a sync that already succeeded is never sent
 * again, even when the job runs twice. Retries happen here, through the `RetryExecutor`;
 * every failed attempt is recorded before the next one starts.
 */
export class SyncIntegration {
  constructor(
    private readonly messages: MessageRepository,
    private readonly tickets: IncidentTicketGateway,
    private readonly replies: CustomerReplyGateway,
    private readonly retry: RetryExecutor,
  ) {}

  async execute({ messageId, target }: SyncJob): Promise<SyncIntegrationResult> {
    const message = await this.messages.findById(messageId);
    if (!message) {
      return { outcome: 'not_found' };
    }
    const sync = findSync(message, target);
    if (sync?.status !== 'pending') {
      return { outcome: 'not_pending', status: sync?.status ?? null };
    }

    let attempts = sync.attempts;
    try {
      const receipt = await this.retry.execute(
        () => {
          attempts += 1;
          return this.deliver(target, message);
        },
        {
          onFailedAttempt: async ({ error, nextDelayMs }) => {
            if (nextDelayMs !== null) {
              await this.messages.updateSync(messageId, target, {
                attempts,
                lastError: describeError(error),
              });
            }
          },
        },
      );
      await this.messages.updateSync(messageId, target, {
        status: 'success',
        attempts,
        lastError: null,
        externalRef: receipt.externalRef,
      });
      return { outcome: 'success', attempts, externalRef: receipt.externalRef };
    } catch (error) {
      const lastError = describeError(error);
      await this.messages.updateSync(messageId, target, { status: 'failed', attempts, lastError });
      return { outcome: 'failed', attempts, lastError };
    }
  }

  private deliver(target: SyncTarget, message: Message): Promise<DeliveryReceipt> {
    switch (target) {
      case 'notion':
        return this.createTicket(message);
      case 'whatsapp':
        return this.sendAutoReply(message);
    }
  }

  private createTicket(message: Message): Promise<DeliveryReceipt> {
    const { category, urgency, sentiment, summary } = message.triage;
    if (category === null || urgency === null || sentiment === null || summary === null) {
      throw new Error('Cannot create a ticket before the message is triaged');
    }
    return this.tickets.createTicket({
      messageId: message.externalMessageId,
      title: `[${urgency}] ${category} - ${message.customerName}`,
      category,
      urgency,
      sentiment,
      summary,
      customerName: message.customerName,
      senderPhone: message.senderPhone,
    });
  }

  private sendAutoReply(message: Message): Promise<DeliveryReceipt> {
    const ticket = findSync(message, 'notion');
    const ticketRef = ticket?.status === 'success' ? ticket.externalRef : null;
    return this.replies.sendText(
      message.senderPhone,
      buildAutoReplyText(message.customerName, ticketRef),
    );
  }
}
