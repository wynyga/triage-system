import { beforeEach, describe, expect, it } from 'vitest';
import { RecoverPendingWork } from '../../../backend/src/modules/messages/application/recover-pending-work.use-case.js';
import { FakeSyncJobQueue, FakeTriageJobQueue } from '../support/fakes.js';
import { InMemoryMessageRepository } from '../support/in-memory-message-repository.js';
import { buildMessage, escalatedTriage } from '../support/message-fixtures.js';

describe('RecoverPendingWork', () => {
  let repository: InMemoryMessageRepository;
  let triageQueue: FakeTriageJobQueue;
  let syncQueue: FakeSyncJobQueue;
  let useCase: RecoverPendingWork;

  beforeEach(() => {
    repository = new InMemoryMessageRepository();
    triageQueue = new FakeTriageJobQueue();
    syncQueue = new FakeSyncJobQueue();
    useCase = new RecoverPendingWork(repository, triageQueue, syncQueue);
  });

  it('queues triage again for messages still pending', async () => {
    const pending = buildMessage();
    repository.add(pending);

    const result = await useCase.execute();

    expect(triageQueue.enqueued).toEqual([pending.id]);
    expect(result.triage).toBe(1);
  });

  it('queues only the pending syncs of escalated messages', async () => {
    const escalated = buildMessage({ triage: escalatedTriage() });
    escalated.syncs[0] = { ...escalated.syncs[0]!, status: 'success', externalRef: 'page-1' };
    const lowUrgency = buildMessage({ triage: { ...escalatedTriage(), urgency: 'Low' } });
    repository.add(escalated);
    repository.add(lowUrgency);

    const result = await useCase.execute();

    // Notion already succeeded; only the WhatsApp reply was left without a job.
    expect(syncQueue.enqueued.map(({ job }) => job)).toEqual([
      { messageId: escalated.id, target: 'whatsapp' },
    ]);
    expect(result).toEqual({ triage: 0, syncs: 1 });
  });

  it('does nothing when every piece of work is finished', async () => {
    const done = buildMessage({ triage: escalatedTriage() });
    done.syncs = done.syncs.map((sync) => ({ ...sync, status: 'success' }));
    repository.add(done);

    expect(await useCase.execute()).toEqual({ triage: 0, syncs: 0 });
    expect(triageQueue.enqueued).toHaveLength(0);
    expect(syncQueue.enqueued).toHaveLength(0);
  });
});
