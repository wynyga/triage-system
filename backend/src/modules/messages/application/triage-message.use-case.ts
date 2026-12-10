import { isEscalationUrgency } from '@triage/contracts';
import { describeError } from '../domain/errors.js';
import type { Message } from '../domain/message.js';
import type { SyncJobQueue } from '../domain/ports/job-queues.port.js';
import type {
  CompletedTriage,
  MessageRepository,
} from '../domain/ports/message-repository.port.js';
import type {
  TriageClassification,
  TriageClassifier,
} from '../domain/ports/triage-classifier.port.js';
import { FALLBACK_TRIAGE } from '../domain/triage-fallback.js';

/**
 * The WhatsApp reply quotes the Notion ticket number when the ticket already exists, so the
 * reply job starts a little later than the ticket job. It never waits for the ticket: if
 * Notion is slow or down, the reply goes out without the number.
 */
export const AUTO_REPLY_HEAD_START_MS = 2_000;

export type TriageMessageResult =
  | { outcome: 'not_found' }
  | {
      outcome: 'triaged' | 'already_triaged';
      source: CompletedTriage['source'] | 'manual' | null;
      escalated: boolean;
      /** Why the fallback was used, when it was. */
      fallbackReason: string | null;
    };

/**
 * Runs AI triage for one message and decides on escalation.
 *
 * The LLM can never make us lose a message: any failure or invalid output stores the
 * fallback values with `source = fallback`. The escalation step reads the stored state, so a
 * job that runs twice (or resumes after a crash) only queues the syncs that are still pending.
 */
export class TriageMessage {
  constructor(
    private readonly messages: MessageRepository,
    private readonly classifier: TriageClassifier,
    private readonly syncQueue: SyncJobQueue,
  ) {}

  async execute(messageId: string): Promise<TriageMessageResult> {
    const message = await this.messages.findById(messageId);
    if (!message) {
      return { outcome: 'not_found' };
    }

    let outcome: 'triaged' | 'already_triaged' = 'already_triaged';
    let fallbackReason: string | null = null;
    let current = message;

    if (message.triage.status === 'pending') {
      const triage = toCompletedTriage(await this.classify(message.messageText));
      fallbackReason = triage.source === 'fallback' ? triage.error : null;
      if (await this.messages.completeTriage(messageId, triage)) {
        outcome = 'triaged';
      }
      current = (await this.messages.findById(messageId)) ?? message;
    }

    const escalated = await this.dispatchSyncs(current);
    return { outcome, source: current.triage.source, escalated, fallbackReason };
  }

  private async classify(messageText: string): Promise<TriageClassification> {
    try {
      return await this.classifier.classify(messageText);
    } catch (error) {
      return { ok: false, reason: describeError(error), model: null, rawOutput: null };
    }
  }

  /** High/Critical: queue every pending sync. Otherwise: mark pending syncs as skipped. */
  private async dispatchSyncs(message: Message): Promise<boolean> {
    const { triage } = message;
    if (triage.status !== 'completed' || triage.urgency === null) {
      return false;
    }
    const escalate = isEscalationUrgency(triage.urgency);
    for (const sync of message.syncs) {
      if (sync.status !== 'pending') {
        continue;
      }
      if (escalate) {
        await this.syncQueue.enqueueSync(
          { messageId: message.id, target: sync.target },
          { delayMs: sync.target === 'whatsapp' ? AUTO_REPLY_HEAD_START_MS : 0 },
        );
      } else {
        await this.messages.transitionSync(message.id, sync.target, 'pending', {
          status: 'skipped',
        });
      }
    }
    return escalate;
  }
}

function toCompletedTriage(classification: TriageClassification): CompletedTriage {
  if (classification.ok) {
    return {
      ...classification.output,
      source: 'llm',
      model: classification.model,
      rawOutput: classification.rawOutput,
      error: null,
    };
  }
  return {
    ...FALLBACK_TRIAGE,
    source: 'fallback',
    model: classification.model,
    rawOutput: classification.rawOutput,
    error: classification.reason,
  };
}
