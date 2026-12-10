import type { IncomingMessagePayload } from '@triage/contracts';
import { DuplicateMessageError } from '../domain/errors.js';
import type { Message } from '../domain/message.js';
import type { TriageJobQueue } from '../domain/ports/job-queues.port.js';
import type { MessageRepository } from '../domain/ports/message-repository.port.js';

export interface ReceiveIncomingMessageResult {
  message: Message;
  /** True when `message_id` was already stored; nothing new was queued. */
  duplicate: boolean;
}

/**
 * Stores an incoming webhook message and queues it for triage. Never waits for the LLM.
 * `message_id` is the idempotency key: repeat deliveries return the stored message.
 *
 * A repeat delivery of a message whose triage is still pending queues triage again. This
 * covers a first delivery that stored the message but failed to queue it (e.g. Redis was
 * down, so the sender got a 500 and retried). Queueing is idempotent per message, so a
 * job that is already waiting is not added twice.
 */
export class ReceiveIncomingMessage {
  constructor(
    private readonly messages: MessageRepository,
    private readonly triageQueue: TriageJobQueue,
  ) {}

  async execute(
    payload: IncomingMessagePayload,
    rawPayload: unknown,
  ): Promise<ReceiveIncomingMessageResult> {
    const existing = await this.messages.findByExternalId(payload.message_id);
    if (existing) {
      return this.duplicateOf(existing);
    }

    let message: Message;
    try {
      message = await this.messages.createWithPendingTriage({
        externalMessageId: payload.message_id,
        senderPhone: payload.sender_phone,
        customerName: payload.customer_name,
        messageText: payload.message_text,
        sentAt: new Date(payload.timestamp),
        rawPayload,
      });
    } catch (error) {
      // Two deliveries of the same message raced past the lookup above; the unique
      // constraint picked a winner, so this request is the duplicate.
      if (error instanceof DuplicateMessageError) {
        const winner = await this.messages.findByExternalId(payload.message_id);
        if (winner) {
          return this.duplicateOf(winner);
        }
      }
      throw error;
    }

    await this.triageQueue.enqueueTriage(message.id);
    return { message, duplicate: false };
  }

  private async duplicateOf(message: Message): Promise<ReceiveIncomingMessageResult> {
    if (message.triage.status === 'pending') {
      await this.triageQueue.enqueueTriage(message.id);
    }
    return { message, duplicate: true };
  }
}
