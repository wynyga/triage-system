import { z } from 'zod';
import { postJson } from '../../../../shared/http/http-client.js';
import { HttpResponseFormatError } from '../../../../shared/http/http-errors.js';
import type {
  CustomerReplyGateway,
  DeliveryReceipt,
} from '../../domain/ports/integration-gateways.port.js';

const sendMessageResponseSchema = z.object({ messageId: z.string().min(1) });

/** Sends a text message through the (mock) WhatsApp Business API. One attempt; no retries here. */
export class WhatsAppHttpGateway implements CustomerReplyGateway {
  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs: number,
  ) {}

  async sendText(to: string, text: string): Promise<DeliveryReceipt> {
    const url = `${this.baseUrl.replace(/\/+$/, '')}/v1/messages`;
    const response = await postJson(url, { to, text }, { timeoutMs: this.timeoutMs });

    const parsed = sendMessageResponseSchema.safeParse(response);
    if (!parsed.success) {
      throw new HttpResponseFormatError(url, 'expected { messageId }');
    }
    return { externalRef: parsed.data.messageId };
  }
}
