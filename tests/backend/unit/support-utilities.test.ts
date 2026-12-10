import { describe, expect, it } from 'vitest';
import { loadAppConfig } from '../../../backend/src/config/app-config.js';
import { GetMetricsOverview } from '../../../backend/src/modules/metrics/application/get-metrics-overview.use-case.js';
import { buildAutoReplyText } from '../../../backend/src/modules/messages/domain/auto-reply.js';
import {
  isValidWebhookSignature,
  signWebhookBody,
} from '../../../backend/src/modules/messages/presentation/webhook-signature.js';
import { maskPhone } from '../../../backend/src/shared/logging/mask.js';

const baseEnv = {
  DATABASE_URL: 'postgresql://triage:triage@localhost:5432/triage',
  REDIS_URL: 'redis://localhost:6379',
  NOTION_API_URL: 'http://localhost:4000/notion',
  WHATSAPP_API_URL: 'http://localhost:4000/whatsapp',
};

describe('loadAppConfig', () => {
  it('applies defaults and resolves LLM_PROVIDER=auto to mock without a key', () => {
    const config = loadAppConfig({ ...baseEnv, LLM_PROVIDER: 'auto', LLM_API_KEY: '' });

    expect(config.llm.provider).toBe('mock');
    expect(config.port).toBe(3000);
    expect(config.integrations).toMatchObject({ maxAttempts: 4, backoffBaseMs: 500 });
    expect(config.webhookSecret).toBeUndefined();
  });

  it('resolves auto to a real provider when a key is set', () => {
    expect(loadAppConfig({ ...baseEnv, LLM_API_KEY: 'sk-test' }).llm.provider).toBe('openai');
  });

  it('splits CORS_ORIGIN into a list', () => {
    const config = loadAppConfig({ ...baseEnv, CORS_ORIGIN: 'http://a.test, http://b.test' });

    expect(config.corsOrigins).toEqual(['http://a.test', 'http://b.test']);
  });

  it('fails fast with every invalid variable listed', () => {
    expect(() => loadAppConfig({ ...baseEnv, DATABASE_URL: 'nope', PORT: 'abc' })).toThrow(
      /DATABASE_URL[\s\S]*PORT|PORT[\s\S]*DATABASE_URL/,
    );
  });

  it('requires an API key for an explicit real provider', () => {
    expect(() => loadAppConfig({ ...baseEnv, LLM_PROVIDER: 'gemini' })).toThrow(/LLM_API_KEY/);
  });
});

describe('webhook signature', () => {
  const body = Buffer.from('{"message_id":"MSG-1"}');

  it('accepts the HMAC of the raw body', () => {
    expect(isValidWebhookSignature(body, signWebhookBody(body, 'secret'), 'secret')).toBe(true);
  });

  it.each([
    ['a missing header', undefined],
    ['a wrong secret', signWebhookBody(body, 'other')],
    ['a malformed header', 'sha256=xyz'],
    ['no algorithm prefix', signWebhookBody(body, 'secret').replace('sha256=', '')],
  ])('rejects %s', (_label, header) => {
    expect(isValidWebhookSignature(body, header, 'secret')).toBe(false);
  });
});

describe('maskPhone', () => {
  it('keeps the country/operator prefix and the last 4 digits', () => {
    expect(maskPhone('+6281234567890')).toBe('+62812****7890');
  });

  it('masks short values completely', () => {
    expect(maskPhone('+62812')).toBe('******');
  });
});

describe('buildAutoReplyText', () => {
  it('adds the ticket number only when there is one', () => {
    expect(buildAutoReplyText('Budi', 'T-1')).toMatch(/^Halo Budi,.*Nomor tiket: T-1\.$/);
    expect(buildAutoReplyText('Budi', null)).not.toContain('tiket');
  });
});

describe('GetMetricsOverview', () => {
  it('fills every enum key and derives the escalated count', async () => {
    const useCase = new GetMetricsOverview({
      readCounts: async () => ({
        totalMessages: 7,
        pendingTriageCount: 2,
        failedSyncCount: 1,
        byCategory: { Billing: 3, 'Bug/Technical Issue': 2 },
        byUrgency: { High: 2, Critical: 1, Low: 2 },
      }),
    });

    await expect(useCase.execute()).resolves.toEqual({
      totalMessages: 7,
      escalatedCount: 3,
      pendingTriageCount: 2,
      failedSyncCount: 1,
      byCategory: {
        'Bug/Technical Issue': 2,
        Billing: 3,
        'Feature Request': 0,
        'General Inquiry': 0,
      },
      byUrgency: { Low: 2, Medium: 0, High: 2, Critical: 1 },
    });
  });
});
