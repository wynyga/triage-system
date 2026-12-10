import { z } from 'zod';
import { CATEGORIES, SENTIMENTS, URGENCIES } from './enums.js';

export const categorySchema = z.enum(CATEGORIES);
export const sentimentSchema = z.enum(SENTIMENTS);
export const urgencySchema = z.enum(URGENCIES);

/** Upper bound for the actionable summary (the brief asks for at most 2 sentences). */
export const SUMMARY_MAX_SENTENCES = 2;
export const SUMMARY_MAX_LENGTH = 500;

/**
 * Structured output the LLM must produce for one message.
 * The backend parser validates raw LLM text against this schema and falls back
 * to safe defaults when validation fails.
 */
export const triageOutputSchema = z.object({
  category: categorySchema,
  sentiment: sentimentSchema,
  urgency: urgencySchema,
  summary: z.string().trim().min(1).max(SUMMARY_MAX_LENGTH),
});
export type TriageOutput = z.infer<typeof triageOutputSchema>;
