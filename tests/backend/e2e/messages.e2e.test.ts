import { apiErrorSchema, messageListResponseSchema, messageViewSchema } from '@triage/contracts';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FakeSyncJobQueue } from '../support/fakes.js';
import { InMemoryMessageRepository } from '../support/in-memory-message-repository.js';
import { buildMessage, escalatedTriage } from '../support/message-fixtures.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

describe('messages API', () => {
  const repository = new InMemoryMessageRepository();
  let ctx: TestApp;
  let syncQueue: FakeSyncJobQueue;
  const server = () => ctx.app.getHttpServer();

  const pending = buildMessage({ receivedAt: new Date('2026-12-01T10:00:00Z') });
  const escalated = buildMessage({
    triage: escalatedTriage(),
    receivedAt: new Date('2026-12-01T11:00:00Z'),
  });
  escalated.syncs[0] = { ...escalated.syncs[0]!, status: 'failed', lastError: 'HTTP 500' };

  beforeAll(async () => {
    repository.add(pending);
    repository.add(escalated);
    ctx = await createTestApp({ repository });
    syncQueue = ctx.syncQueue;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('lists messages newest first in the contract shape', async () => {
    const response = await request(server()).get('/api/messages').expect(200);

    const body = messageListResponseSchema.parse(response.body);
    expect(body.data.map((m) => m.id)).toEqual([escalated.id, pending.id]);
    expect(body.meta).toEqual({ page: 1, pageSize: 20, total: 2, totalPages: 1 });
  });

  it('filters by urgency and never matches pending messages', async () => {
    const response = await request(server())
      .get('/api/messages?urgency=Critical&category=Bug%2FTechnical%20Issue')
      .expect(200);

    expect(messageListResponseSchema.parse(response.body).data.map((m) => m.id)).toEqual([
      escalated.id,
    ]);
  });

  it('rejects an invalid filter with 400', async () => {
    const response = await request(server()).get('/api/messages?urgency=urgent').expect(400);

    expect(apiErrorSchema.parse(response.body).details?.[0]?.path).toBe('urgency');
  });

  it('returns 404 for an unknown or malformed id', async () => {
    await request(server()).get('/api/messages/00000000-0000-4000-8000-999999999999').expect(404);
    const response = await request(server()).get('/api/messages/abc').expect(404);

    expect(apiErrorSchema.parse(response.body).error).toBe('NOT_FOUND');
  });

  it('returns 409 when overriding a pending triage', async () => {
    const response = await request(server())
      .patch(`/api/messages/${pending.id}/triage`)
      .send({ category: 'Billing' })
      .expect(409);

    expect(apiErrorSchema.parse(response.body).error).toBe('CONFLICT');
  });

  it('overrides the category of a triaged message', async () => {
    const response = await request(server())
      .patch(`/api/messages/${escalated.id}/triage`)
      .send({ category: 'Billing' })
      .expect(200);

    expect(messageViewSchema.parse(response.body).triage).toMatchObject({
      category: 'Billing',
      source: 'manual',
      urgency: 'Critical',
    });
  });

  it('re-queues unfinished work on startup', () => {
    // The escalated message's WhatsApp sync is pending with no job: recovered at boot.
    expect(syncQueue.enqueued.map(({ job }) => job)).toEqual([
      { messageId: escalated.id, target: 'whatsapp' },
    ]);
    expect(ctx.triageQueue.enqueued).toEqual([pending.id]);
  });

  it('retries a failed sync with 202 and rejects a second retry with 409', async () => {
    const before = syncQueue.enqueued.length;
    const response = await request(server())
      .post(`/api/messages/${escalated.id}/syncs/notion/retry`)
      .expect(202);

    expect(messageViewSchema.parse(response.body).syncs[0]?.status).toBe('pending');
    expect(syncQueue.targets().slice(before)).toEqual(['notion']);
    await request(server()).post(`/api/messages/${escalated.id}/syncs/notion/retry`).expect(409);
  });

  it('rejects an unknown sync target with 400', async () => {
    await request(server()).post(`/api/messages/${escalated.id}/syncs/slack/retry`).expect(400);
  });
});
