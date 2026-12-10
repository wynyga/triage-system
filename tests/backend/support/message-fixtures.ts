import { SYNC_TARGETS, type IncomingMessagePayload } from '@triage/contracts';
import type { Message, Triage } from '../../../backend/src/modules/messages/domain/message.js';

export const validPayload: IncomingMessagePayload = {
  message_id: 'MSG-2026-001',
  sender_phone: '+6281234567890',
  customer_name: 'Budi Santoso',
  message_text: 'Aplikasi selalu force close saat saya klik tombol bayar!',
  timestamp: '2026-11-30T10:00:00Z',
};

export const pendingTriage = (): Triage => ({
  status: 'pending',
  category: null,
  sentiment: null,
  urgency: null,
  summary: null,
  source: null,
  model: null,
  rawOutput: null,
  error: null,
  overriddenAt: null,
});

export const escalatedTriage = (): Triage => ({
  status: 'completed',
  category: 'Bug/Technical Issue',
  sentiment: 'Negative',
  urgency: 'Critical',
  summary: 'Checkout crashes when paying.',
  source: 'llm',
  model: 'test-model',
  rawOutput: '{}',
  error: null,
  overriddenAt: null,
});

let counter = 0;

/** A stored message with one `pending` sync per target, unless overridden. */
export function buildMessage(overrides: Partial<Message> = {}): Message {
  counter += 1;
  return {
    id: `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
    externalMessageId: `MSG-${counter}`,
    senderPhone: '+6281234567890',
    customerName: 'Budi Santoso',
    messageText: 'Aplikasi selalu force close saat saya klik tombol bayar!',
    sentAt: new Date('2026-11-30T10:00:00Z'),
    receivedAt: new Date('2026-11-30T10:00:01Z'),
    triage: pendingTriage(),
    syncs: SYNC_TARGETS.map((target) => ({
      target,
      status: 'pending',
      attempts: 0,
      lastError: null,
      externalRef: null,
      updatedAt: new Date('2026-11-30T10:00:01Z'),
    })),
    ...overrides,
  };
}
