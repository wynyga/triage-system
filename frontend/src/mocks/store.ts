import {
  CATEGORIES,
  isEscalationUrgency,
  URGENCIES,
  type Category,
  type ListMessagesQuery,
  type MessageListResponse,
  type MessageView,
  type MetricsOverview,
  type SyncTarget,
} from '@triage/contracts';
import { createFixtureMessages } from './fixtures';

/** Why a mutation was refused, mapped to an HTTP status by the handlers. */
export type StoreFailure = 'NOT_FOUND' | 'CONFLICT';
export type StoreResult = { ok: true; message: MessageView } | { ok: false; reason: StoreFailure };

const zeroCounts = <K extends string>(keys: readonly K[]) =>
  Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;

/**
 * In-memory stand-in for the backend's database. It follows the rules in
 * docs/API.md, so the dashboard is exercised against realistic behaviour.
 */
export class MockStore {
  private messages: MessageView[];

  constructor(messages: MessageView[] = createFixtureMessages()) {
    this.messages = messages;
  }

  list(query: ListMessagesQuery): MessageListResponse {
    // Pending messages are listed, but never match an urgency or category filter.
    const matches = this.messages
      .filter((m) => !query.urgency || m.triage.urgency === query.urgency)
      .filter((m) => !query.category || m.triage.category === query.category)
      .toSorted((a, b) => b.receivedAt.localeCompare(a.receivedAt));

    const start = (query.page - 1) * query.pageSize;
    return {
      data: matches.slice(start, start + query.pageSize),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: matches.length,
        totalPages: Math.ceil(matches.length / query.pageSize),
      },
    };
  }

  get(id: string): MessageView | undefined {
    return this.messages.find((m) => m.id === id);
  }

  overrideCategory(id: string, category: Category, now = new Date()): StoreResult {
    const message = this.get(id);
    if (!message) return { ok: false, reason: 'NOT_FOUND' };
    if (message.triage.status === 'pending') return { ok: false, reason: 'CONFLICT' };

    return this.replace({
      ...message,
      triage: {
        ...message.triage,
        category,
        source: 'manual',
        overriddenAt: now.toISOString(),
      },
    });
  }

  retrySync(id: string, target: SyncTarget, now = new Date()): StoreResult {
    const message = this.get(id);
    if (!message) return { ok: false, reason: 'NOT_FOUND' };
    const sync = message.syncs.find((s) => s.target === target);
    if (sync?.status !== 'failed') return { ok: false, reason: 'CONFLICT' };

    return this.replace({
      ...message,
      syncs: message.syncs.map((s) =>
        s.target === target ? { ...s, status: 'pending', updatedAt: now.toISOString() } : s,
      ),
    });
  }

  /** Simulates the background worker finishing a retried sync. */
  completeSync(id: string, target: SyncTarget, now = new Date()): void {
    const message = this.get(id);
    if (!message) return;
    this.replace({
      ...message,
      syncs: message.syncs.map((s) =>
        s.target === target && s.status === 'pending'
          ? {
              ...s,
              status: 'success',
              attempts: s.attempts + 1,
              lastError: null,
              externalRef: `${target}-ref-retry-${now.getTime()}`,
              updatedAt: now.toISOString(),
            }
          : s,
      ),
    });
  }

  metrics(): MetricsOverview {
    const byCategory = zeroCounts(CATEGORIES);
    const byUrgency = zeroCounts(URGENCIES);
    let pendingTriageCount = 0;
    let escalatedCount = 0;
    let failedSyncCount = 0;

    for (const { triage, syncs } of this.messages) {
      failedSyncCount += syncs.filter((s) => s.status === 'failed').length;
      // Pending messages count towards the total and the pending count only.
      if (triage.status === 'pending') {
        pendingTriageCount += 1;
        continue;
      }
      if (triage.category) byCategory[triage.category] += 1;
      if (triage.urgency) {
        byUrgency[triage.urgency] += 1;
        if (isEscalationUrgency(triage.urgency)) escalatedCount += 1;
      }
    }

    return {
      totalMessages: this.messages.length,
      escalatedCount,
      pendingTriageCount,
      failedSyncCount,
      byCategory,
      byUrgency,
    };
  }

  private replace(updated: MessageView): StoreResult {
    this.messages = this.messages.map((m) => (m.id === updated.id ? updated : m));
    return { ok: true, message: updated };
  }
}
