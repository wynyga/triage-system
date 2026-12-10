import { beforeEach, describe, expect, it } from 'vitest';
import { ReceiveIncomingMessage } from '../../../backend/src/modules/messages/application/receive-incoming-message.use-case.js';
import { FakeTriageJobQueue } from '../support/fakes.js';
import { InMemoryMessageRepository } from '../support/in-memory-message-repository.js';
import { escalatedTriage, validPayload } from '../support/message-fixtures.js';

describe('ReceiveIncomingMessage', () => {
  let repository: InMemoryMessageRepository;
  let triageQueue: FakeTriageJobQueue;
  let useCase: ReceiveIncomingMessage;

  beforeEach(() => {
    repository = new InMemoryMessageRepository();
    triageQueue = new FakeTriageJobQueue();
    useCase = new ReceiveIncomingMessage(repository, triageQueue);
  });

  it('stores the message with pending triage and syncs, then queues triage', async () => {
    const raw = { ...validPayload, channel: 'whatsapp' };

    const { message, duplicate } = await useCase.execute(validPayload, raw);

    expect(duplicate).toBe(false);
    expect(message).toMatchObject({
      externalMessageId: validPayload.message_id,
      senderPhone: validPayload.sender_phone,
      sentAt: new Date(validPayload.timestamp),
      triage: { status: 'pending' },
    });
    expect(message.syncs.map((sync) => [sync.target, sync.status])).toEqual([
      ['notion', 'pending'],
      ['whatsapp', 'pending'],
    ]);
    expect(triageQueue.enqueued).toEqual([message.id]);
  });

  it('returns the stored message for a repeat delivery and queues nothing once triaged', async () => {
    const first = await useCase.execute(validPayload, validPayload);
    await repository.completeTriage(first.message.id, {
      ...escalatedTriage(),
      category: 'Bug/Technical Issue',
      sentiment: 'Negative',
      urgency: 'Critical',
      summary: 'Checkout crashes.',
      source: 'llm',
    });

    const second = await useCase.execute(validPayload, validPayload);

    expect(second.duplicate).toBe(true);
    expect(second.message.id).toBe(first.message.id);
    expect(triageQueue.enqueued).toEqual([first.message.id]);
  });

  it('queues triage again when a repeat delivery finds it still pending', async () => {
    // First delivery stored the message, but queueing failed (Redis down) and the sender
    // got a 500. Its retry must not leave the message pending forever.
    triageQueue.enqueueTriage = async () => {
      throw new Error('connect ECONNREFUSED 127.0.0.1:6379');
    };
    await expect(useCase.execute(validPayload, validPayload)).rejects.toThrow('ECONNREFUSED');
    const queued = new FakeTriageJobQueue();
    useCase = new ReceiveIncomingMessage(repository, queued);

    const retry = await useCase.execute(validPayload, validPayload);

    expect(retry.duplicate).toBe(true);
    expect(retry.message.triage.status).toBe('pending');
    expect(queued.enqueued).toEqual([retry.message.id]);
  });

  it('treats a unique-constraint race as a duplicate', async () => {
    const winner = await repository.createWithPendingTriage({
      externalMessageId: validPayload.message_id,
      senderPhone: validPayload.sender_phone,
      customerName: validPayload.customer_name,
      messageText: validPayload.message_text,
      sentAt: new Date(validPayload.timestamp),
      rawPayload: validPayload,
    });
    // Simulate the race: the lookup misses, the insert then hits the unique constraint.
    repository.findByExternalId = (() => {
      let calls = 0;
      const original = InMemoryMessageRepository.prototype.findByExternalId.bind(repository);
      return async (id: string) => (calls++ === 0 ? null : original(id));
    })();

    const result = await useCase.execute(validPayload, validPayload);

    expect(result.duplicate).toBe(true);
    expect(result.message.id).toBe(winner.id);
    // The winner is still pending here; queueing it again is harmless (same job id).
    expect(triageQueue.enqueued).toEqual([winner.id]);
  });
});
