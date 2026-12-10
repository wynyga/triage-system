import { z } from 'zod';

/**
 * Payload sent by the messaging channel (simulated WhatsApp) to
 * `POST /api/webhooks/incoming-message`.
 *
 * Field names stay snake_case because the shape is defined by the sender.
 * Unknown extra fields are stripped rather than rejected, so the channel can
 * add fields without breaking ingestion.
 */
export const incomingMessageSchema = z.object({
  message_id: z.string().trim().min(1).max(100),
  sender_phone: z.e164(),
  customer_name: z.string().trim().min(1).max(150),
  message_text: z.string().trim().min(1).max(4000),
  timestamp: z.iso.datetime({ offset: true }),
});
export type IncomingMessagePayload = z.infer<typeof incomingMessageSchema>;

/**
 * Response of the webhook.
 * - `accepted` (HTTP 202): stored and queued for triage
 * - `duplicate` (HTTP 200): `message_id` was already received; nothing was reprocessed
 */
export const incomingMessageAckSchema = z.object({
  id: z.uuid(),
  messageId: z.string(),
  status: z.enum(['accepted', 'duplicate']),
});
export type IncomingMessageAck = z.infer<typeof incomingMessageAckSchema>;
