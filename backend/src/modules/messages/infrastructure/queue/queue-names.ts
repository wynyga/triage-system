export const TRIAGE_QUEUE = 'triage';
export const SYNC_QUEUE = 'sync';

export interface TriageJobData {
  messageId: string;
}

/** BullMQ rejects custom ids with one `:`; ids with exactly three parts are allowed. */
export const triageJobId = (messageId: string) => `triage-${messageId}`;
export const syncJobId = (messageId: string, target: string) => `sync:${messageId}:${target}`;
