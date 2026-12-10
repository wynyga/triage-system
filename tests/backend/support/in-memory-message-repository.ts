import { randomUUID } from 'node:crypto';
import {
  SYNC_TARGETS,
  isEscalationUrgency,
  type Category,
  type SyncStatus,
  type SyncTarget,
} from '@triage/contracts';
import { DuplicateMessageError } from '../../../backend/src/modules/messages/domain/errors.js';
import type {
  IntegrationSync,
  Message,
  NewMessage,
} from '../../../backend/src/modules/messages/domain/message.js';
import type { SyncJob } from '../../../backend/src/modules/messages/domain/ports/job-queues.port.js';
import type {
  CompletedTriage,
  MessageListFilter,
  MessagePage,
  MessageRepository,
  SyncUpdate,
} from '../../../backend/src/modules/messages/domain/ports/message-repository.port.js';
import { pendingTriage } from './message-fixtures.js';

/**
 * In-memory `MessageRepository` with the same conditional-update semantics as the Prisma
 * adapter. Returns copies, so tests cannot mutate stored state by accident.
 */
export class InMemoryMessageRepository implements MessageRepository {
  private readonly rows = new Map<string, Message>();

  /** Seeds a message as-is (for tests that start from a given state). */
  add(message: Message): void {
    this.rows.set(message.id, structuredClone(message));
  }

  get(id: string): Message | undefined {
    const row = this.rows.get(id);
    return row ? structuredClone(row) : undefined;
  }

  all(): Message[] {
    return [...this.rows.values()].map((row) => structuredClone(row));
  }

  async createWithPendingTriage(input: NewMessage): Promise<Message> {
    if ([...this.rows.values()].some((row) => row.externalMessageId === input.externalMessageId)) {
      throw new DuplicateMessageError(input.externalMessageId);
    }
    const now = new Date();
    const message: Message = {
      id: randomUUID(),
      externalMessageId: input.externalMessageId,
      senderPhone: input.senderPhone,
      customerName: input.customerName,
      messageText: input.messageText,
      sentAt: input.sentAt,
      receivedAt: now,
      triage: pendingTriage(),
      syncs: SYNC_TARGETS.map((target) => ({
        target,
        status: 'pending',
        attempts: 0,
        lastError: null,
        externalRef: null,
        updatedAt: now,
      })),
    };
    this.rows.set(message.id, message);
    return structuredClone(message);
  }

  async findById(id: string): Promise<Message | null> {
    return this.get(id) ?? null;
  }

  async findByExternalId(externalMessageId: string): Promise<Message | null> {
    const row = [...this.rows.values()].find((r) => r.externalMessageId === externalMessageId);
    return row ? structuredClone(row) : null;
  }

  async list({ page, pageSize, urgency, category }: MessageListFilter): Promise<MessagePage> {
    const matches = [...this.rows.values()]
      .filter((row) => {
        if (!urgency && !category) {
          return true;
        }
        const { triage } = row;
        return (
          triage.status !== 'pending' &&
          (!urgency || triage.urgency === urgency) &&
          (!category || triage.category === category)
        );
      })
      .sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime());
    return {
      items: matches.slice((page - 1) * pageSize, page * pageSize).map((m) => structuredClone(m)),
      total: matches.length,
    };
  }

  async findIdsWithPendingTriage(limit: number): Promise<string[]> {
    return [...this.rows.values()]
      .filter((row) => row.triage.status === 'pending')
      .slice(0, limit)
      .map((row) => row.id);
  }

  async findPendingSyncsOfEscalatedMessages(limit: number): Promise<SyncJob[]> {
    return [...this.rows.values()]
      .filter(
        (row) =>
          row.triage.status === 'completed' &&
          row.triage.urgency !== null &&
          isEscalationUrgency(row.triage.urgency),
      )
      .flatMap((row) =>
        row.syncs
          .filter((sync) => sync.status === 'pending')
          .map((sync) => ({ messageId: row.id, target: sync.target })),
      )
      .slice(0, limit);
  }

  async completeTriage(messageId: string, triage: CompletedTriage): Promise<boolean> {
    const row = this.rows.get(messageId);
    if (row?.triage.status !== 'pending') {
      return false;
    }
    row.triage = { ...row.triage, ...triage, status: 'completed' };
    return true;
  }

  async failTriage(messageId: string, error: string): Promise<void> {
    const row = this.rows.get(messageId);
    if (row?.triage.status === 'pending') {
      row.triage = { ...row.triage, status: 'failed', error };
    }
  }

  async overrideCategory(messageId: string, category: Category, at: Date): Promise<boolean> {
    const row = this.rows.get(messageId);
    if (!row || row.triage.status === 'pending') {
      return false;
    }
    row.triage = { ...row.triage, category, source: 'manual', overriddenAt: at };
    return true;
  }

  async updateSync(messageId: string, target: SyncTarget, update: SyncUpdate): Promise<void> {
    const sync = this.syncOf(messageId, target);
    if (!sync) {
      throw new Error(`No ${target} sync for message ${messageId}`);
    }
    Object.assign(sync, update, { updatedAt: new Date() });
  }

  async transitionSync(
    messageId: string,
    target: SyncTarget,
    expected: SyncStatus,
    update: SyncUpdate,
  ): Promise<boolean> {
    const sync = this.syncOf(messageId, target);
    if (sync?.status !== expected) {
      return false;
    }
    Object.assign(sync, update, { updatedAt: new Date() });
    return true;
  }

  private syncOf(messageId: string, target: SyncTarget): IntegrationSync | undefined {
    return this.rows.get(messageId)?.syncs.find((sync) => sync.target === target);
  }
}
