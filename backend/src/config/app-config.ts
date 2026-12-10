import { z } from 'zod';
import { envSchema, type Env } from './env.schema.js';

export type LlmProviderName = 'openai' | 'openrouter' | 'gemini' | 'mock';

/** Typed, validated configuration used by the rest of the backend. */
export interface AppConfig {
  port: number;
  corsOrigins: string[];
  databaseUrl: string;
  redisUrl: string;
  webhookSecret: string | undefined;
  llm: {
    provider: LlmProviderName;
    apiKey: string | undefined;
    model: string | undefined;
    baseUrl: string | undefined;
    timeoutMs: number;
  };
  integrations: {
    notionApiUrl: string;
    whatsappApiUrl: string;
    timeoutMs: number;
    maxAttempts: number;
    backoffBaseMs: number;
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');

export class InvalidConfigError extends Error {
  constructor(details: string) {
    super(`Invalid environment configuration:\n${details}`);
    this.name = 'InvalidConfigError';
  }
}

/** `auto` resolves to a real provider only when an API key is configured. */
function resolveLlmProvider(env: Env): LlmProviderName {
  if (env.LLM_PROVIDER !== 'auto') {
    return env.LLM_PROVIDER;
  }
  return env.LLM_API_KEY ? 'openai' : 'mock';
}

/** Parses `process.env` (or any record) and fails fast with every problem listed. */
export function loadAppConfig(source: Record<string, string | undefined>): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new InvalidConfigError(z.prettifyError(parsed.error));
  }
  const env = parsed.data;
  const provider = resolveLlmProvider(env);
  if (provider !== 'mock' && !env.LLM_API_KEY) {
    throw new InvalidConfigError(`✖ LLM_API_KEY is required when LLM_PROVIDER=${provider}`);
  }

  return {
    port: env.PORT,
    corsOrigins: env.CORS_ORIGIN,
    databaseUrl: env.DATABASE_URL,
    redisUrl: env.REDIS_URL,
    webhookSecret: env.WEBHOOK_SECRET,
    llm: {
      provider,
      apiKey: env.LLM_API_KEY,
      model: env.LLM_MODEL,
      baseUrl: env.LLM_BASE_URL,
      timeoutMs: env.LLM_TIMEOUT_MS,
    },
    integrations: {
      notionApiUrl: env.NOTION_API_URL,
      whatsappApiUrl: env.WHATSAPP_API_URL,
      timeoutMs: env.INTEGRATION_TIMEOUT_MS,
      maxAttempts: env.INTEGRATION_MAX_ATTEMPTS,
      backoffBaseMs: env.INTEGRATION_BACKOFF_BASE_MS,
    },
  };
}
