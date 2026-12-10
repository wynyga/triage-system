import type {
  Category,
  SyncStatus,
  SyncTarget,
  TriageOutput,
  TriageSource,
  Urgency,
} from '@triage/contracts';
import type { Message, NewMessage } from '../message.js';
import type { SyncJob } from './job-queues.port.js';

export const MESSAGE_REPOSITORY = Symbol('MessageRepository');

export interface MessageListFilter {
  page: number;
  pageSize: number;
  urgency?: Urgency;
  category?: Category;
}

export interface MessagePage {
  items: Message[];
  total: number;
}

export interface CompletedTriage extends TriageOutput {
  source: Extract<TriageSource, 'llm' | 'fallback'>;
  model: string | null;
  rawOutput: string | null;
  error: string | null;
}

export interface SyncUpdate {
  status?: SyncStatus;
  attempts?: number;
  lastError?: string | null;
  externalRef?: string | null;
}

export interface MessageRepository {
  /**
   * Stores the message with a `pending` triage and one `pending` sync per target, in one
   * transaction. Throws `DuplicateMessageError` when `externalMessageId` already exists.
   */
  createWithPendingTriage(input: NewMessage): Promise<Message>;

  findById(id: string): Promise<Message | null>;

  findByExternalId(externalMessageId: string): Promise<Message | null>;

  /** Newest first. Messages with a pending triage never match an urgency/category filter. */
  list(filter: MessageListFilter): Promise<MessagePage>;

  /** Ids of messages whose triage is still pending (used to recover lost jobs). */
  findIdsWithPendingTriage(limit: number): Promise<string[]>;

  /**
   * Syncs still `pending` whose message has a completed High/Critical triage, oldest first
   * (used to recover lost sync jobs).
   */
  findPendingSyncsOfEscalatedMessages(limit: number): Promise<SyncJob[]>;

  /**
   * Saves the triage result only if the triage is still `pending`.
   * Returns false when another run already completed it.
   */
  completeTriage(messageId: string, triage: CompletedTriage): Promise<boolean>;

  /** Marks a still-pending triage as `failed` (infrastructure error after all job attempts). */
  failTriage(messageId: string, error: string): Promise<void>;

  /**
   * Sets the category, `source = manual` and `overriddenAt`, only if the triage is not
   * `pending`. Returns false when the precondition did not hold.
   */
  overrideCategory(messageId: string, category: Category, at: Date): Promise<boolean>;

  updateSync(messageId: string, target: SyncTarget, update: SyncUpdate): Promise<void>;

  /**
   * Compare-and-set: applies `update` only if the sync is currently in `expected` status.
   * Returns false when it was not.
   */
  transitionSync(
    messageId: string,
    target: SyncTarget,
    expected: SyncStatus,
    update: SyncUpdate,
  ): Promise<boolean>;
}
