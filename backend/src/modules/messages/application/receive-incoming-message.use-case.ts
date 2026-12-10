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
      return { message: existing, duplicate: true };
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
          return { message: winner, duplicate: true };
        }
      }
      throw error;
    }

    await this.triageQueue.enqueueTriage(message.id);
    return { message, duplicate: false };
  }
}
