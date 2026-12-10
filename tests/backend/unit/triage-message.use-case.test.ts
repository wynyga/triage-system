import type { TriageOutput } from '@triage/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  AUTO_REPLY_HEAD_START_MS,
  TriageMessage,
} from '../../../backend/src/modules/messages/application/triage-message.use-case.js';
import type { Message } from '../../../backend/src/modules/messages/domain/message.js';
import { FALLBACK_TRIAGE } from '../../../backend/src/modules/messages/domain/triage-fallback.js';
import { FakeClassifier, FakeSyncJobQueue } from '../support/fakes.js';
import { InMemoryMessageRepository } from '../support/in-memory-message-repository.js';
import { buildMessage } from '../support/message-fixtures.js';

const output = (overrides: Partial<TriageOutput> = {}): TriageOutput => ({
  category: 'Bug/Technical Issue',
  sentiment: 'Negative',
  urgency: 'High',
  summary: 'Checkout crashes on pay.',
  ...overrides,
});

const llmSays = (value: TriageOutput) =>
  new FakeClassifier(async () => ({
    ok: true,
    output: value,
    model: 'gpt-test',
    rawOutput: JSON.stringify(value),
  }));

describe('TriageMessage', () => {
  let repository: InMemoryMessageRepository;
  let syncQueue: FakeSyncJobQueue;
  let message: Message;

  beforeEach(() => {
    repository = new InMemoryMessageRepository();
    syncQueue = new FakeSyncJobQueue();
    message = buildMessage();
    repository.add(message);
  });

  it.each(['High', 'Critical'] as const)(
    'escalates %s urgency to both targets',
    async (urgency) => {
      const useCase = new TriageMessage(repository, llmSays(output({ urgency })), syncQueue);

      const result = await useCase.execute(message.id);

      expect(result).toMatchObject({ outcome: 'triaged', source: 'llm', escalated: true });
      expect(syncQueue.targets()).toEqual(['notion', 'whatsapp']);
      expect(repository.get(message.id)?.triage).toMatchObject({
        status: 'completed',
        urgency,
        source: 'llm',
        model: 'gpt-test',
      });
    },
  );

  it('gives the ticket a head start before the WhatsApp reply', async () => {
    await new TriageMessage(repository, llmSays(output()), syncQueue).execute(message.id);

    expect(syncQueue.enqueued.map(({ job, options }) => [job.target, options?.delayMs])).toEqual([
      ['notion', 0],
      ['whatsapp', AUTO_REPLY_HEAD_START_MS],
    ]);
  });

  it.each(['Low', 'Medium'] as const)('skips both syncs for %s urgency', async (urgency) => {
    const useCase = new TriageMessage(repository, llmSays(output({ urgency })), syncQueue);

    const result = await useCase.execute(message.id);

    expect(result).toMatchObject({ outcome: 'triaged', escalated: false });
    expect(syncQueue.enqueued).toHaveLength(0);
    expect(repository.get(message.id)?.syncs.map((sync) => sync.status)).toEqual([
      'skipped',
      'skipped',
    ]);
  });

  it('stores fallback values when the LLM output is invalid', async () => {
    const classifier = new FakeClassifier(async () => ({
      ok: false,
      reason: 'LLM output contains no complete JSON object',
      model: 'gpt-test',
      rawOutput: 'not json',
    }));

    const result = await new TriageMessage(repository, classifier, syncQueue).execute(message.id);

    expect(result).toMatchObject({
      outcome: 'triaged',
      source: 'fallback',
      fallbackReason: 'LLM output contains no complete JSON object',
    });
    expect(repository.get(message.id)?.triage).toMatchObject({
      ...FALLBACK_TRIAGE,
      status: 'completed',
      source: 'fallback',
      rawOutput: 'not json',
      error: 'LLM output contains no complete JSON object',
    });
  });

  it('stores fallback values when the LLM call throws (never loses the message)', async () => {
    const classifier = new FakeClassifier(async () => {
      throw new Error('HTTP 503 from https://api.example.com');
    });

    const result = await new TriageMessage(repository, classifier, syncQueue).execute(message.id);

    expect(result).toMatchObject({ outcome: 'triaged', source: 'fallback', escalated: false });
    expect(repository.get(message.id)?.triage).toMatchObject({
      status: 'completed',
      urgency: 'Medium',
      error: 'HTTP 503 from https://api.example.com',
    });
    // Fallback urgency is Medium: a broken LLM never escalates.
    expect(syncQueue.enqueued).toHaveLength(0);
  });

  it('does not call the LLM again for a message that is already triaged', async () => {
    const classifier = llmSays(output({ urgency: 'Low' }));
    const useCase = new TriageMessage(repository, classifier, syncQueue);

    await useCase.execute(message.id);
    const second = await useCase.execute(message.id);

    expect(second).toMatchObject({ outcome: 'already_triaged' });
    expect(classifier.calls).toBe(1);
  });

  it('a re-run queues only the syncs that are still pending', async () => {
    repository.add(
      buildMessage({
        id: message.id,
        triage: { ...repository.get(message.id)!.triage, status: 'completed', urgency: 'High' },
        syncs: repository
          .get(message.id)!
          .syncs.map((sync) =>
            sync.target === 'notion' ? { ...sync, status: 'success', externalRef: 'page-1' } : sync,
          ),
      }),
    );

    await new TriageMessage(repository, llmSays(output()), syncQueue).execute(message.id);

    expect(syncQueue.targets()).toEqual(['whatsapp']);
  });

  it('ignores a job for a message that no longer exists', async () => {
    const useCase = new TriageMessage(repository, llmSays(output()), syncQueue);

    await expect(useCase.execute('missing')).resolves.toEqual({ outcome: 'not_found' });
  });
});
