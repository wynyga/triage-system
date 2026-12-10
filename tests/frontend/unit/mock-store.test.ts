import { CATEGORIES, metricsOverviewSchema, URGENCIES } from '@triage/contracts';
import { describe, expect, it } from 'vitest';
import { createFixtureMessages, fixtureIds } from '../../../frontend/src/mocks/fixtures';
import { MockStore } from '../../../frontend/src/mocks/store';

const listAll = { page: 1, pageSize: 100 };

describe('MSW fixtures', () => {
  const messages = createFixtureMessages();
  const completed = messages.filter((m) => m.triage.status === 'completed');
  const syncStatuses = new Set(messages.flatMap((m) => m.syncs.map((s) => s.status)));

  it('cover every category, urgency, sync status and triage source', () => {
    expect(new Set(completed.map((m) => m.triage.category))).toEqual(new Set(CATEGORIES));
    expect(new Set(completed.map((m) => m.triage.urgency))).toEqual(new Set(URGENCIES));
    expect(syncStatuses).toEqual(new Set(['pending', 'success', 'failed', 'skipped']));
    expect(new Set(messages.map((m) => m.triage.source))).toEqual(
      new Set([null, 'llm', 'fallback', 'manual']),
    );
  });

  it('only escalate High and Critical messages to the integrations', () => {
    for (const message of completed) {
      const escalated = message.triage.urgency === 'High' || message.triage.urgency === 'Critical';
      const skipped = message.syncs.every((s) => s.status === 'skipped');
      expect(skipped).toBe(!escalated);
    }
  });
});

describe('MockStore', () => {
  it('never matches a pending message against an urgency filter', () => {
    const store = new MockStore();
    const all = store.list(listAll).data.map((m) => m.id);
    const low = store.list({ ...listAll, urgency: 'Low' }).data.map((m) => m.id);
    expect(all).toContain(fixtureIds.pendingTriage);
    expect(low).not.toContain(fixtureIds.pendingTriage);
  });

  it('paginates with total and totalPages', () => {
    const page = new MockStore().list({ page: 2, pageSize: 5 });
    expect(page.data).toHaveLength(5);
    expect(page.meta).toEqual({ page: 2, pageSize: 5, total: 12, totalPages: 3 });
  });

  it('refuses to override a pending triage and to retry a sync that has not failed', () => {
    const store = new MockStore();
    expect(store.overrideCategory(fixtureIds.pendingTriage, 'Billing')).toEqual({
      ok: false,
      reason: 'CONFLICT',
    });
    expect(store.retrySync(fixtureIds.criticalNotionFailed, 'whatsapp')).toEqual({
      ok: false,
      reason: 'CONFLICT',
    });
    expect(store.retrySync('missing', 'notion')).toEqual({ ok: false, reason: 'NOT_FOUND' });
  });

  it('resets a failed sync to pending on retry, and completes it later', () => {
    const store = new MockStore();
    const result = store.retrySync(fixtureIds.criticalNotionFailed, 'notion');
    expect(result.ok && result.message.syncs[0]?.status).toBe('pending');

    store.completeSync(fixtureIds.criticalNotionFailed, 'notion');
    expect(store.get(fixtureIds.criticalNotionFailed)?.syncs[0]).toMatchObject({
      status: 'success',
      lastError: null,
    });
  });

  it('computes metrics that satisfy the contract and exclude pending messages', () => {
    const metrics = new MockStore().metrics();
    expect(metricsOverviewSchema.parse(metrics)).toEqual(metrics);
    const categorised = Object.values(metrics.byCategory).reduce((a, b) => a + b, 0);
    expect(categorised).toBe(metrics.totalMessages - metrics.pendingTriageCount);
  });
});
