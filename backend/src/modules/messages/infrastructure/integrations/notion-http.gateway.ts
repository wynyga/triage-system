import { z } from 'zod';
import { postJson } from '../../../../shared/http/http-client.js';
import { HttpResponseFormatError } from '../../../../shared/http/http-errors.js';
import type {
  DeliveryReceipt,
  IncidentTicket,
  IncidentTicketGateway,
} from '../../domain/ports/integration-gateways.port.js';

const createPageResponseSchema = z.object({ id: z.string().min(1), url: z.string() });

/** Creates an incident page through the (mock) Notion API. One attempt; no retries here. */
export class NotionHttpGateway implements IncidentTicketGateway {
  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs: number,
  ) {}

  async createTicket(ticket: IncidentTicket): Promise<DeliveryReceipt> {
    const url = `${this.baseUrl.replace(/\/+$/, '')}/v1/pages`;
    const { title, ...properties } = ticket;
    const response = await postJson(url, { title, properties }, { timeoutMs: this.timeoutMs });

    const parsed = createPageResponseSchema.safeParse(response);
    if (!parsed.success) {
      throw new HttpResponseFormatError(url, 'expected { id, url }');
    }
    return { externalRef: parsed.data.id };
  }
}
