import type { TriageOutput } from '@triage/contracts';

export const TRIAGE_CLASSIFIER = Symbol('TriageClassifier');

export type TriageClassification =
  | { ok: true; output: TriageOutput; model: string; rawOutput: string }
  | { ok: false; reason: string; model: string | null; rawOutput: string | null };

/** Classifies a customer message (LLM call + safe parsing). */
export interface TriageClassifier {
  /** Should resolve with `ok: false` rather than throw, but callers must tolerate both. */
  classify(messageText: string): Promise<TriageClassification>;
}
