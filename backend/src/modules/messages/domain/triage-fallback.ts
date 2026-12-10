import type { TriageOutput } from '@triage/contracts';

/**
 * Safe values used when the LLM fails or returns something unusable.
 * Medium urgency does not escalate, so a broken LLM never spams Notion or WhatsApp;
 * the message stays visible on the dashboard (`source = fallback`) for a human to review.
 */
export const FALLBACK_TRIAGE: TriageOutput = {
  category: 'General Inquiry',
  sentiment: 'Neutral',
  urgency: 'Medium',
  summary: 'Automatic triage was unavailable. Please review this message manually.',
};
