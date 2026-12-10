import type { Category, Sentiment, Urgency } from '@triage/contracts';

export const INCIDENT_TICKET_GATEWAY = Symbol('IncidentTicketGateway');
export const CUSTOMER_REPLY_GATEWAY = Symbol('CustomerReplyGateway');

export interface IncidentTicket {
  messageId: string;
  title: string;
  category: Category;
  urgency: Urgency;
  sentiment: Sentiment;
  summary: string;
  customerName: string;
  senderPhone: string;
}

export interface DeliveryReceipt {
  /** Id assigned by the third party. */
  externalRef: string;
}

/** Incident workspace (Notion). Errors are thrown; the retry executor decides what to retry. */
export interface IncidentTicketGateway {
  createTicket(ticket: IncidentTicket): Promise<DeliveryReceipt>;
}

/** Customer messaging channel (WhatsApp Business API). */
export interface CustomerReplyGateway {
  sendText(to: string, text: string): Promise<DeliveryReceipt>;
}
