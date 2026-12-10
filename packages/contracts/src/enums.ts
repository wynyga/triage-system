/**
 * Domain enumerations shared by every package.
 *
 * Each list is declared `as const` so it can drive both a Zod enum (runtime
 * validation) and a union type (compile time) from a single source.
 */

export const CATEGORIES = [
  'Bug/Technical Issue',
  'Billing',
  'Feature Request',
  'General Inquiry',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const SENTIMENTS = ['Positive', 'Neutral', 'Negative'] as const;
export type Sentiment = (typeof SENTIMENTS)[number];

/** Ordered from least to most urgent. */
export const URGENCIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export type Urgency = (typeof URGENCIES)[number];

/** Urgency levels that trigger the Notion ticket and the WhatsApp auto-reply. */
export const ESCALATION_URGENCIES = ['High', 'Critical'] as const satisfies readonly Urgency[];

export function isEscalationUrgency(urgency: Urgency): boolean {
  return (ESCALATION_URGENCIES as readonly Urgency[]).includes(urgency);
}

/**
 * Where the current triage values came from.
 * - `llm`: parsed from a valid LLM response
 * - `fallback`: LLM failed or returned invalid output; safe defaults were applied
 * - `manual`: overridden by an operator from the dashboard
 */
export const TRIAGE_SOURCES = ['llm', 'fallback', 'manual'] as const;
export type TriageSource = (typeof TRIAGE_SOURCES)[number];

export const TRIAGE_STATUSES = ['pending', 'completed', 'failed'] as const;
export type TriageStatus = (typeof TRIAGE_STATUSES)[number];

export const SYNC_TARGETS = ['notion', 'whatsapp'] as const;
export type SyncTarget = (typeof SYNC_TARGETS)[number];

/**
 * - `pending`: queued or retrying
 * - `success`: delivered to the third-party service
 * - `failed`: retries exhausted; can be re-triggered manually
 * - `skipped`: not required (urgency below High)
 */
export const SYNC_STATUSES = ['pending', 'success', 'failed', 'skipped'] as const;
export type SyncStatus = (typeof SYNC_STATUSES)[number];
