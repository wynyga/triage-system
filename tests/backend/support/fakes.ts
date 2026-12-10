import type {
  CustomerReplyGateway,
  DeliveryReceipt,
  IncidentTicket,
  IncidentTicketGateway,
} from '../../../backend/src/modules/messages/domain/ports/integration-gateways.port.js';
import type {
  EnqueueOptions,
  SyncJob,
  SyncJobQueue,
  TriageJobQueue,
} from '../../../backend/src/modules/messages/domain/ports/job-queues.port.js';
import type {
  TriageClassification,
  TriageClassifier,
} from '../../../backend/src/modules/messages/domain/ports/triage-classifier.port.js';

/** Records enqueued jobs instead of talking to Redis. */
export class FakeTriageJobQueue implements TriageJobQueue {
  readonly enqueued: string[] = [];

  async enqueueTriage(messageId: string): Promise<void> {
    this.enqueued.push(messageId);
  }
}

export class FakeSyncJobQueue implements SyncJobQueue {
  readonly enqueued: { job: SyncJob; options: EnqueueOptions | undefined }[] = [];

  async enqueueSync(job: SyncJob, options?: EnqueueOptions): Promise<void> {
    this.enqueued.push({ job, options });
  }

  targets(): string[] {
    return this.enqueued.map(({ job }) => job.target);
  }
}

export class FakeClassifier implements TriageClassifier {
  calls = 0;

  constructor(private readonly respond: () => Promise<TriageClassification>) {}

  classify(): Promise<TriageClassification> {
    this.calls += 1;
    return this.respond();
  }
}

/** Each call shifts the next scripted outcome: an Error is thrown, anything else returned. */
type Script = (DeliveryReceipt | Error)[];

function next(script: Script, name: string): Promise<DeliveryReceipt> {
  const outcome = script.shift();
  if (outcome === undefined) {
    return Promise.reject(new Error(`${name}: no scripted outcome left`));
  }
  return outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome);
}

export class ScriptedTicketGateway implements IncidentTicketGateway {
  readonly tickets: IncidentTicket[] = [];

  constructor(private readonly script: Script) {}

  createTicket(ticket: IncidentTicket): Promise<DeliveryReceipt> {
    this.tickets.push(ticket);
    return next(this.script, 'ticket gateway');
  }
}

export class ScriptedReplyGateway implements CustomerReplyGateway {
  readonly sent: { to: string; text: string }[] = [];

  constructor(private readonly script: Script) {}

  sendText(to: string, text: string): Promise<DeliveryReceipt> {
    this.sent.push({ to, text });
    return next(this.script, 'reply gateway');
  }
}
