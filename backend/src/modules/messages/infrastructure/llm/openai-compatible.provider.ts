import { z } from 'zod';
import { postJson } from '../../../../shared/http/http-client.js';
import { HttpResponseFormatError } from '../../../../shared/http/http-errors.js';
import type { LlmProvider } from './llm-provider.js';
import type { ChatPrompt } from './triage-prompt.js';

export interface OpenAiCompatibleOptions {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

const chatCompletionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

/**
 * Chat Completions API over plain `fetch`. Works for OpenAI and for OpenRouter (and any other
 * compatible endpoint) through `baseUrl`. Asks for JSON mode, but the caller still validates.
 */
export class OpenAiCompatibleProvider implements LlmProvider {
  readonly model: string;

  constructor(private readonly options: OpenAiCompatibleOptions) {
    this.model = options.model;
  }

  async complete(prompt: ChatPrompt): Promise<string> {
    const url = `${this.options.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    const response = await postJson(
      url,
      {
        model: this.options.model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user },
        ],
      },
      {
        headers: { authorization: `Bearer ${this.options.apiKey}` },
        timeoutMs: this.options.timeoutMs,
      },
    );

    const parsed = chatCompletionSchema.safeParse(response);
    const content = parsed.success ? parsed.data.choices[0]?.message.content : undefined;
    if (typeof content !== 'string') {
      throw new HttpResponseFormatError(url, 'no message content in chat completion');
    }
    return content;
  }
}
