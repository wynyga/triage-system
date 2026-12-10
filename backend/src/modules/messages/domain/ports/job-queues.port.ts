import type { SyncTarget } from '@triage/contracts';

export const TRIAGE_JOB_QUEUE = Symbol('TriageJobQueue');
export const SYNC_JOB_QUEUE = Symbol('SyncJobQueue');

export interface TriageJobQueue {
  /** Idempotent: a job already queued for this message is not added twice. */
  enqueueTriage(messageId: string): Promise<void>;
}

export interface SyncJob {
  messageId: string;
  target: SyncTarget;
}

export interface EnqueueOptions {
  /** Wait before the job becomes runnable. */
  delayMs?: number;
}

export interface SyncJobQueue {
  /** Idempotent: a job already queued for this message and target is not added twice. */
  enqueueSync(job: SyncJob, options?: EnqueueOptions): Promise<void>;
}
