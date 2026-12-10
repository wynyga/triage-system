import type { AppConfig } from '../../../../config/app-config.js';
import { GeminiProvider } from './gemini.provider.js';
import type { LlmProvider } from './llm-provider.js';
import { MockLlmProvider } from './mock.provider.js';
import { OpenAiCompatibleProvider } from './openai-compatible.provider.js';

const DEFAULTS = {
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4.1-mini' },
  gemini: { model: 'gemini-2.5-flash' },
} as const;

/** Picks the LLM adapter from configuration (`auto` was already resolved by the config). */
export function createLlmProvider(llm: AppConfig['llm']): LlmProvider {
  if (llm.provider === 'mock' || !llm.apiKey) {
    return new MockLlmProvider();
  }
  if (llm.provider === 'gemini') {
    return new GeminiProvider({
      apiKey: llm.apiKey,
      model: llm.model ?? DEFAULTS.gemini.model,
      timeoutMs: llm.timeoutMs,
      baseUrl: llm.baseUrl,
    });
  }
  const defaults = DEFAULTS[llm.provider];
  return new OpenAiCompatibleProvider({
    apiKey: llm.apiKey,
    baseUrl: llm.baseUrl ?? defaults.baseUrl,
    model: llm.model ?? defaults.model,
    timeoutMs: llm.timeoutMs,
  });
}
