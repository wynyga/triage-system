import { beforeEach, describe, expect, it } from 'vitest';
import { SyncIntegration } from '../../../backend/src/modules/messages/application/sync-integration.use-case.js';
import type { Message } from '../../../backend/src/modules/messages/domain/message.js';
import { HttpStatusError, HttpTimeoutError } from '../../../backend/src/shared/http/http-errors.js';
import { RetryPolicy } from '../../../backend/src/shared/retry/retry-policy.js';
import { ScriptedReplyGateway, ScriptedTicketGateway } from '../support/fakes.js';
import { InMemoryMessageRepository } from '../support/in-memory-message-repository.js';
import { buildMessage, escalatedTriage } from '../support/message-fixtures.js';

const MAX_ATTEMPTS = 3;
const serverError = () =>
  new HttpStatusError(500, 'http://mock/notion/v1/pages', 'boom', undefined);
const badRequest = () => new HttpStatusError(400, 'http://mock/notion/v1/pages', 'bad', undefined);

describe('SyncIntegration', () => {
  let repository: InMemoryMessageRepository;
  let message: Message;

  // No real waiting: the retry policy sleeps through an injected no-op.
  const retry = new RetryPolicy({
    maxAttempts: MAX_ATTEMPTS,
    baseDelayMs: 100,
    sleep: async () => undefined,
  });

  const createUseCase = (tickets: ScriptedTicketGateway, replies: ScriptedReplyGateway) =>
    new SyncIntegration(repository, tickets, replies, retry);

  beforeEach(() => {
    repository = new InMemoryMessageRepository();
    message = buildMessage({ triage: escalatedTriage() });
    repository.add(message);
  });

  it('creates the ticket and stores the external ref on success', async () => {
    const tickets = new ScriptedTicketGateway([{ externalRef: 'page-1' }]);
    const useCase = createUseCase(tickets, new ScriptedReplyGateway([]));

    const result = await useCase.execute({ messageId: message.id, target: 'notion' });

    expect(result).toEqual({ outcome: 'success', attempts: 1, externalRef: 'page-1' });
    expect(repository.get(message.id)?.syncs[0]).toMatchObject({
      target: 'notion',
      status: 'success',
      attempts: 1,
      externalRef: 'page-1',
      lastError: null,
    });
    expect(tickets.tickets[0]).toMatchObject({
      messageId: message.externalMessageId,
      urgency: 'Critical',
      category: 'Bug/Technical Issue',
    });
  });

  it('retries transient errors and counts every attempt', async () => {
    const tickets = new ScriptedTicketGateway([
      serverError(),
      new HttpTimeoutError('http://mock', 5000),
      { externalRef: 'page-2' },
    ]);

    const result = await createUseCase(tickets, new ScriptedReplyGateway([])).execute({
      messageId: message.id,
      target: 'notion',
    });

    expect(result).toEqual({ outcome: 'success', attempts: 3, externalRef: 'page-2' });
  });

  it('marks the sync failed with lastError once retries are exhausted', async () => {
    const tickets = new ScriptedTicketGateway([serverError(), serverError(), serverError()]);

    const result = await createUseCase(tickets, new ScriptedReplyGateway([])).execute({
      messageId: message.id,
      target: 'notion',
    });

    expect(result).toMatchObject({ outcome: 'failed', attempts: MAX_ATTEMPTS });
    expect(repository.get(message.id)?.syncs[0]).toMatchObject({
      status: 'failed',
      attempts: MAX_ATTEMPTS,
      lastError: expect.stringContaining('HTTP 500'),
      externalRef: null,
    });
  });

  it('fails at once on a non-retryable 4xx', async () => {
    const tickets = new ScriptedTicketGateway([badRequest(), { externalRef: 'never' }]);

    const result = await createUseCase(tickets, new ScriptedReplyGateway([])).execute({
      messageId: message.id,
      target: 'notion',
    });

    expect(result).toMatchObject({ outcome: 'failed', attempts: 1 });
    expect(tickets.tickets).toHaveLength(1);
  });

  it('a failing target does not affect the other target', async () => {
    const tickets = new ScriptedTicketGateway([serverError(), serverError(), serverError()]);
    const replies = new ScriptedReplyGateway([{ externalRef: 'wamid.1' }]);
    const useCase = createUseCase(tickets, replies);

    await useCase.execute({ messageId: message.id, target: 'notion' });
    const reply = await useCase.execute({ messageId: message.id, target: 'whatsapp' });

    expect(reply).toEqual({ outcome: 'success', attempts: 1, externalRef: 'wamid.1' });
    const [notion, whatsapp] = repository.get(message.id)?.syncs ?? [];
    expect(notion?.status).toBe('failed');
    expect(whatsapp).toMatchObject({ status: 'success', externalRef: 'wamid.1' });
    // No ticket was created, so the reply carries no ticket number.
    expect(replies.sent[0]?.text).not.toContain('Nomor tiket');
  });

  it('includes the ticket number in the reply when the ticket exists', async () => {
    const tickets = new ScriptedTicketGateway([{ externalRef: 'TICKET-42' }]);
    const replies = new ScriptedReplyGateway([{ externalRef: 'wamid.2' }]);
    const useCase = createUseCase(tickets, replies);

    await useCase.execute({ messageId: message.id, target: 'notion' });
    await useCase.execute({ messageId: message.id, target: 'whatsapp' });

    expect(replies.sent[0]).toEqual({
      to: message.senderPhone,
      text: expect.stringContaining('Nomor tiket: TICKET-42.'),
    });
    expect(replies.sent[0]?.text).toMatch(/^Halo Budi Santoso, terima kasih/);
  });

  it('never sends a sync that already succeeded, even if the job runs twice', async () => {
    const tickets = new ScriptedTicketGateway([
      { externalRef: 'page-1' },
      { externalRef: 'page-2' },
    ]);
    const useCase = createUseCase(tickets, new ScriptedReplyGateway([]));

    await useCase.execute({ messageId: message.id, target: 'notion' });
    const second = await useCase.execute({ messageId: message.id, target: 'notion' });

    expect(second).toEqual({ outcome: 'not_pending', status: 'success' });
    expect(tickets.tickets).toHaveLength(1);
    expect(repository.get(message.id)?.syncs[0]?.externalRef).toBe('page-1');
  });

  it('keeps counting attempts across a manual retry', async () => {
    const tickets = new ScriptedTicketGateway([
      serverError(),
      serverError(),
      serverError(),
      { externalRef: 'page-3' },
    ]);
    const useCase = createUseCase(tickets, new ScriptedReplyGateway([]));

    await useCase.execute({ messageId: message.id, target: 'notion' });
    await repository.transitionSync(message.id, 'notion', 'failed', { status: 'pending' });
    const result = await useCase.execute({ messageId: message.id, target: 'notion' });

    expect(result).toEqual({ outcome: 'success', attempts: 4, externalRef: 'page-3' });
  });

  it('ignores a job for a message that no longer exists', async () => {
    const useCase = createUseCase(new ScriptedTicketGateway([]), new ScriptedReplyGateway([]));

    await expect(useCase.execute({ messageId: 'missing', target: 'notion' })).resolves.toEqual({
      outcome: 'not_found',
    });
  });
});
