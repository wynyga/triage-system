import { beforeEach, describe, expect, it } from 'vitest';
import { ReceiveIncomingMessage } from '../../../backend/src/modules/messages/application/receive-incoming-message.use-case.js';
import { FakeTriageJobQueue } from '../support/fakes.js';
import { InMemoryMessageRepository } from '../support/in-memory-message-repository.js';
import { validPayload } from '../support/message-fixtures.js';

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

  it('returns the stored message for a repeat delivery and queues nothing', async () => {
    const first = await useCase.execute(validPayload, validPayload);

    const second = await useCase.execute(validPayload, validPayload);

    expect(second).toEqual({ message: first.message, duplicate: true });
    expect(triageQueue.enqueued).toHaveLength(1);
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
    expect(triageQueue.enqueued).toHaveLength(0);
  });
});
