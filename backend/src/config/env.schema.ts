import { z } from 'zod';

/** Values of `LLM_PROVIDER`. `auto` picks a real provider when an API key is present. */
export const LLM_PROVIDER_SETTINGS = ['auto', 'openai', 'openrouter', 'gemini', 'mock'] as const;

const optionalString = z
  .string()
  .trim()
  .transform((value) => (value === '' ? undefined : value))
  .optional();

const positiveInt = (fallback: number) => z.coerce.number().int().positive().default(fallback);

/**
 * Environment variables read by the backend (see `.env.example`).
 * Parsed once at startup; the process refuses to start when a value is invalid.
 */
export const envSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CORS_ORIGIN: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin !== ''),
    ),
  WEBHOOK_SECRET: optionalString,

  LLM_PROVIDER: z.enum(LLM_PROVIDER_SETTINGS).default('auto'),
  LLM_API_KEY: optionalString,
  LLM_MODEL: optionalString,
  LLM_BASE_URL: optionalString.pipe(z.url().optional()),
  LLM_TIMEOUT_MS: positiveInt(15_000),

  NOTION_API_URL: z.url(),
  WHATSAPP_API_URL: z.url(),
  INTEGRATION_TIMEOUT_MS: positiveInt(5_000),
  INTEGRATION_MAX_ATTEMPTS: positiveInt(4),
  INTEGRATION_BACKOFF_BASE_MS: positiveInt(500),
});

export type Env = z.infer<typeof envSchema>;
