import type {
  Category,
  Sentiment,
  SyncStatus,
  SyncTarget,
  TriageSource,
  TriageStatus,
  Urgency,
} from '@triage/contracts';

/** AI triage state of a message. Values stay null while `status` is `pending`. */
export interface Triage {
  status: TriageStatus;
  category: Category | null;
  sentiment: Sentiment | null;
  urgency: Urgency | null;
  summary: string | null;
  source: TriageSource | null;
  /** LLM model that produced the values (e.g. `gpt-4.1-mini`, `mock`). */
  model: string | null;
  /** Raw LLM text, kept for debugging. */
  rawOutput: string | null;
  /** Why the fallback values were used. */
  error: string | null;
  overriddenAt: Date | null;
}

/** Delivery state of one third-party integration for one message. */
export interface IntegrationSync {
  target: SyncTarget;
  status: SyncStatus;
  attempts: number;
  lastError: string | null;
  externalRef: string | null;
  updatedAt: Date;
}

/** A customer message received through the webhook, with its triage and syncs. */
export interface Message {
  id: string;
  /** `message_id` from the sender; the idempotency key. */
  externalMessageId: string;
  senderPhone: string;
  customerName: string;
  messageText: string;
  sentAt: Date;
  receivedAt: Date;
  triage: Triage;
  syncs: IntegrationSync[];
}

/** Data needed to store a new message. */
export interface NewMessage {
  externalMessageId: string;
  senderPhone: string;
  customerName: string;
  messageText: string;
  sentAt: Date;
  /** Request body exactly as received. */
  rawPayload: unknown;
}

export function findSync(message: Message, target: SyncTarget): IntegrationSync | undefined {
  return message.syncs.find((sync) => sync.target === target);
}
