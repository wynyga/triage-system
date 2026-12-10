import { incomingMessageSchema } from '@triage/contracts';
import { describe, expect, it } from 'vitest';

const validPayload = {
  message_id: 'MSG-2026-001',
  sender_phone: '+6281234567890',
  customer_name: 'Budi Santoso',
  message_text: 'Aplikasi selalu force close saat saya klik tombol bayar!',
  timestamp: '2026-11-30T10:00:00Z',
};

describe('incomingMessageSchema', () => {
  it('accepts the payload from the brief', () => {
    const result = incomingMessageSchema.safeParse(validPayload);

    expect(result.success).toBe(true);
  });

  it('trims text fields and strips unknown fields', () => {
    const result = incomingMessageSchema.parse({
      ...validPayload,
      customer_name: '  Budi Santoso  ',
      channel: 'whatsapp',
    });

    expect(result.customer_name).toBe('Budi Santoso');
    expect(result).not.toHaveProperty('channel');
  });

  it('accepts a timestamp with a timezone offset', () => {
    const result = incomingMessageSchema.safeParse({
      ...validPayload,
      timestamp: '2026-11-30T17:00:00+07:00',
    });

    expect(result.success).toBe(true);
  });

  it.each([
    ['message_id', { message_id: '' }],
    ['message_id', { message_id: undefined }],
    ['sender_phone', { sender_phone: '081234567890' }],
    ['sender_phone', { sender_phone: '+62 812-3456' }],
    ['customer_name', { customer_name: '   ' }],
    ['message_text', { message_text: '' }],
    ['message_text', { message_text: 'x'.repeat(4001) }],
    ['timestamp', { timestamp: '30/11/2026 10:00' }],
  ])('rejects an invalid %s', (field, override) => {
    const result = incomingMessageSchema.safeParse({ ...validPayload, ...override });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path[0])).toContain(field);
  });
});
