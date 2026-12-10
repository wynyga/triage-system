import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createMockApp } from '../../../mock-services/src/app.js';
import { decideFailure } from '../../../mock-services/src/failure-injector.js';

const sequence =
  (...values: number[]) =>
  () =>
    values.shift() ?? 0;

const notionBody = {
  title: '[High] Bug/Technical Issue - Budi',
  properties: {
    messageId: 'MSG-1',
    category: 'Bug/Technical Issue',
    urgency: 'High',
    sentiment: 'Negative',
    summary: 'Crash on pay.',
    customerName: 'Budi',
    senderPhone: '+6281234567890',
  },
};

describe('decideFailure', () => {
  it.each(['429', '500', 'timeout'] as const)('the X-Mock-Fail header forces %s', (mode) => {
    expect(decideFailure(mode, 0)).toBe(mode);
  });

  it('ignores an unknown header value', () => {
    expect(decideFailure('418', 0)).toBeNull();
  });

  it('never fails at rate 0 and always fails at rate 1', () => {
    expect(decideFailure(undefined, 0, sequence(0))).toBeNull();
    expect(decideFailure(undefined, 1, sequence(0.99, 0))).toBe('429');
  });

  it('spreads random failures over 429, 500 and timeout', () => {
    expect(decideFailure(undefined, 0.5, sequence(0.1, 0.1))).toBe('429');
    expect(decideFailure(undefined, 0.5, sequence(0.1, 0.5))).toBe('500');
    expect(decideFailure(undefined, 0.5, sequence(0.1, 0.9))).toBe('timeout');
    expect(decideFailure(undefined, 0.5, sequence(0.6))).toBeNull();
  });
});

describe('mock services app', () => {
  const app = createMockApp({ failureRate: 0, hangMs: 50, retryAfterSeconds: 2 });

  it('creates a Notion page', async () => {
    const response = await request(app).post('/notion/v1/pages').send(notionBody).expect(200);

    expect(response.body).toEqual({
      id: expect.any(String),
      url: expect.stringContaining('notion'),
    });
  });

  it('sends a WhatsApp message', async () => {
    const response = await request(app)
      .post('/whatsapp/v1/messages')
      .send({ to: '+6281234567890', text: 'Halo' })
      .expect(200);

    expect(response.body.messageId).toMatch(/^wamid\./);
  });

  it('validates request bodies', async () => {
    await request(app).post('/whatsapp/v1/messages').send({ to: '+62' }).expect(400);
  });

  it('answers 429 with Retry-After when forced', async () => {
    const response = await request(app)
      .post('/notion/v1/pages')
      .set('X-Mock-Fail', '429')
      .send(notionBody)
      .expect(429);

    expect(response.headers['retry-after']).toBe('2');
  });

  it('answers 500 when forced', async () => {
    await request(app)
      .post('/whatsapp/v1/messages')
      .set('X-Mock-Fail', '500')
      .send({ to: '+6281234567890', text: 'Halo' })
      .expect(500);
  });

  it('hangs on a forced timeout, longer than the client waits', async () => {
    const started = Date.now();

    await request(app)
      .post('/notion/v1/pages')
      .set('X-Mock-Fail', 'timeout')
      .send(notionBody)
      .expect(504);

    expect(Date.now() - started).toBeGreaterThanOrEqual(45);
  });

  it('serves the health check without failure injection', async () => {
    const failing = createMockApp({ failureRate: 1, hangMs: 50, retryAfterSeconds: 1 });

    await request(failing).get('/health').expect(200, { status: 'ok' });
  });
});
