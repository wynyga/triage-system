import { z } from 'zod';
import { postJson } from '../../../../shared/http/http-client.js';
import { HttpResponseFormatError } from '../../../../shared/http/http-errors.js';
import type { LlmProvider } from './llm-provider.js';
import type { ChatPrompt } from './triage-prompt.js';

export interface GeminiOptions {
  apiKey: string;
  model: string;
  timeoutMs: number;
  baseUrl?: string;
}

const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

const generateContentSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string().optional() })) }),
      }),
    )
    .min(1),
});

/** Gemini `generateContent` over plain `fetch`, with JSON output requested. */
export class GeminiProvider implements LlmProvider {
  readonly model: string;

  constructor(private readonly options: GeminiOptions) {
    this.model = options.model;
  }

  async complete(prompt: ChatPrompt): Promise<string> {
    const baseUrl = (this.options.baseUrl ?? DEFAULT_GEMINI_BASE_URL).replace(/\/+$/, '');
    const url = `${baseUrl}/models/${encodeURIComponent(this.options.model)}:generateContent`;
    const response = await postJson(
      url,
      {
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json' },
      },
      {
        // Header rather than `?key=`, so the key never shows up in URLs or error messages.
        headers: { 'x-goog-api-key': this.options.apiKey },
        timeoutMs: this.options.timeoutMs,
      },
    );

    const parsed = generateContentSchema.safeParse(response);
    const text = parsed.success
      ? parsed.data.candidates[0]?.content.parts.map((part) => part.text ?? '').join('')
      : undefined;
    if (!text) {
      throw new HttpResponseFormatError(url, 'no text in Gemini candidates');
    }
    return text;
  }
}
