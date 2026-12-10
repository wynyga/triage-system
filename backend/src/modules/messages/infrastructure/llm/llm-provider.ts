import type { ChatPrompt } from './triage-prompt.js';

/** One LLM backend. Returns the raw text of the answer; parsing happens elsewhere. */
export interface LlmProvider {
  /** Model id recorded with the triage result. */
  readonly model: string;
  complete(prompt: ChatPrompt): Promise<string>;
}
