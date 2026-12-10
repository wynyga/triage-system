import type { IncomingMessageAck, MessageView } from '@triage/contracts';
import type { Message } from '../domain/message.js';

/** Domain entity -> API view. Internal fields (raw LLM output, errors, model) stay private. */
export function toMessageView(message: Message): MessageView {
  const { triage } = message;
  return {
    id: message.id,
    messageId: message.externalMessageId,
    senderPhone: message.senderPhone,
    customerName: message.customerName,
    messageText: message.messageText,
    sentAt: message.sentAt.toISOString(),
    receivedAt: message.receivedAt.toISOString(),
    triage: {
      status: triage.status,
      category: triage.category,
      sentiment: triage.sentiment,
      urgency: triage.urgency,
      summary: triage.summary,
      source: triage.source,
      overriddenAt: triage.overriddenAt?.toISOString() ?? null,
    },
    syncs: message.syncs.map((sync) => ({
      target: sync.target,
      status: sync.status,
      attempts: sync.attempts,
      lastError: sync.lastError,
      externalRef: sync.externalRef,
      updatedAt: sync.updatedAt.toISOString(),
    })),
  };
}

export function toAck(message: Message, duplicate: boolean): IncomingMessageAck {
  return {
    id: message.id,
    messageId: message.externalMessageId,
    status: duplicate ? 'duplicate' : 'accepted',
  };
}
