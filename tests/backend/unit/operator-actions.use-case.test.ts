import { beforeEach, describe, expect, it } from 'vitest';
import { OverrideCategory } from '../../../backend/src/modules/messages/application/override-category.use-case.js';
import { RetrySync } from '../../../backend/src/modules/messages/application/retry-sync.use-case.js';
import {
  MessageNotFoundError,
  StateConflictError,
} from '../../../backend/src/modules/messages/domain/errors.js';
import { FakeSyncJobQueue } from '../support/fakes.js';
import { InMemoryMessageRepository } from '../support/in-memory-message-repository.js';
import { buildMessage, escalatedTriage } from '../support/message-fixtures.js';

const NOW = new Date('2026-12-01T08:00:00Z');

describe('OverrideCategory', () => {
  let repository: InMemoryMessageRepository;
  let useCase: OverrideCategory;

  beforeEach(() => {
    repository = new InMemoryMessageRepository();
    useCase = new OverrideCategory(repository, () => NOW);
  });

  it('changes only the category and marks the source as manual', async () => {
    const message = buildMessage({ triage: escalatedTriage() });
    repository.add(message);

    const updated = await useCase.execute(message.id, 'Billing');

    expect(updated.triage).toEqual({
      ...message.triage,
      category: 'Billing',
      source: 'manual',
      overriddenAt: NOW,
    });
    expect(updated.syncs).toEqual(message.syncs);
  });

  it('rejects the change while triage is pending (409)', async () => {
    const message = buildMessage();
    repository.add(message);

    await expect(useCase.execute(message.id, 'Billing')).rejects.toBeInstanceOf(StateConflictError);
  });

  it('reports an unknown message (404)', async () => {
    await expect(useCase.execute('missing', 'Billing')).rejects.toBeInstanceOf(
      MessageNotFoundError,
    );
  });
});

describe('RetrySync', () => {
  let repository: InMemoryMessageRepository;
  let syncQueue: FakeSyncJobQueue;
  let useCase: RetrySync;

  beforeEach(() => {
    repository = new InMemoryMessageRepository();
    syncQueue = new FakeSyncJobQueue();
    useCase = new RetrySync(repository, syncQueue);
  });

  it('resets a failed sync to pending and queues it', async () => {
    const message = buildMessage({ triage: escalatedTriage() });
    message.syncs[0] = {
      ...message.syncs[0]!,
      status: 'failed',
      attempts: 4,
      lastError: 'HTTP 500',
    };
    repository.add(message);

    const updated = await useCase.execute(message.id, 'notion');

    expect(updated.syncs[0]).toMatchObject({ status: 'pending', attempts: 4, lastError: null });
    expect(syncQueue.enqueued).toEqual([
      { job: { messageId: message.id, target: 'notion' }, options: undefined },
    ]);
  });

  it.each(['pending', 'success', 'skipped'] as const)(
    'rejects a retry when the sync is %s (409)',
    async (status) => {
      const message = buildMessage({ triage: escalatedTriage() });
      message.syncs[1] = { ...message.syncs[1]!, status };
      repository.add(message);

      await expect(useCase.execute(message.id, 'whatsapp')).rejects.toBeInstanceOf(
        StateConflictError,
      );
      expect(syncQueue.enqueued).toHaveLength(0);
    },
  );

  it('puts the sync back to failed when the retry cannot be queued', async () => {
    const message = buildMessage({ triage: escalatedTriage() });
    message.syncs[0] = { ...message.syncs[0]!, status: 'failed', lastError: 'HTTP 500' };
    repository.add(message);
    syncQueue.enqueueSync = async () => {
      throw new Error('connect ECONNREFUSED 127.0.0.1:6379');
    };

    await expect(useCase.execute(message.id, 'notion')).rejects.toThrow('ECONNREFUSED');

    // Still retryable from the dashboard, with the reason visible to the operator.
    expect(repository.get(message.id)?.syncs[0]).toMatchObject({
      status: 'failed',
      lastError: expect.stringContaining('Retry could not be queued'),
    });
  });

  it('reports an unknown message (404)', async () => {
    await expect(useCase.execute('missing', 'notion')).rejects.toBeInstanceOf(MessageNotFoundError);
  });
});
