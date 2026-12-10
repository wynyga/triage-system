import { apiErrorSchema, incomingMessageAckSchema } from '@triage/contracts';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { signWebhookBody } from '../../../backend/src/modules/messages/presentation/webhook-signature.js';
import { validPayload } from '../support/message-fixtures.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

const WEBHOOK = '/api/webhooks/incoming-message';

describe('POST /api/webhooks/incoming-message', () => {
  let ctx: TestApp | undefined;

  afterEach(async () => {
    await ctx?.app.close();
    ctx = undefined;
    delete process.env.WEBHOOK_SECRET;
  });

  it('accepts a valid payload with 202, stores it and queues triage', async () => {
    ctx = await createTestApp();

    const response = await request(ctx.app.getHttpServer())
      .post(WEBHOOK)
      .send({ ...validPayload, channel: 'whatsapp' })
      .expect(202);

    const ack = incomingMessageAckSchema.parse(response.body);
    expect(ack).toMatchObject({ messageId: validPayload.message_id, status: 'accepted' });
    expect(ctx.triageQueue.enqueued).toEqual([ack.id]);
    const stored = ctx.repository.get(ack.id);
    expect(stored).toMatchObject({ customerName: 'Budi Santoso', triage: { status: 'pending' } });
  });

  it('returns 200 duplicate for a repeated message_id and stores nothing new', async () => {
    ctx = await createTestApp();
    const server = ctx.app.getHttpServer();
    const first = await request(server).post(WEBHOOK).send(validPayload).expect(202);

    const second = await request(server).post(WEBHOOK).send(validPayload).expect(200);

    expect(second.body).toEqual({ ...first.body, status: 'duplicate' });
    expect(ctx.repository.all()).toHaveLength(1);
    // Triage is still pending here (no worker in tests), so the repeat queues it again;
    // BullMQ ignores it while the first job is still waiting (same job id).
    expect(ctx.triageQueue.enqueued).toEqual([first.body.id, first.body.id]);
  });

  it('rejects an invalid payload with 400 and field details', async () => {
    ctx = await createTestApp();

    const response = await request(ctx.app.getHttpServer())
      .post(WEBHOOK)
      .send({ ...validPayload, sender_phone: '0812-3456', message_text: '' })
      .expect(400);

    const error = apiErrorSchema.parse(response.body);
    expect(error.error).toBe('VALIDATION_ERROR');
    expect(error.details?.map((detail) => detail.path).sort()).toEqual([
      'message_text',
      'sender_phone',
    ]);
    expect(ctx.repository.all()).toHaveLength(0);
    expect(ctx.triageQueue.enqueued).toHaveLength(0);
  });

  it('rejects malformed JSON with 400 in the ApiError shape', async () => {
    ctx = await createTestApp();

    const response = await request(ctx.app.getHttpServer())
      .post(WEBHOOK)
      .set('content-type', 'application/json')
      .send('{"message_id": ')
      .expect(400);

    expect(apiErrorSchema.parse(response.body).error).toBe('VALIDATION_ERROR');
  });

  describe('with WEBHOOK_SECRET set', () => {
    const secret = 'e2e-secret';

    it('returns 401 for a missing or wrong signature', async () => {
      ctx = await createTestApp({ env: { WEBHOOK_SECRET: secret } });
      const body = JSON.stringify(validPayload);
      const server = ctx.app.getHttpServer();

      for (const signature of [undefined, signWebhookBody(body, 'wrong-secret')]) {
        const call = request(server).post(WEBHOOK).set('content-type', 'application/json');
        const response = await (signature ? call.set('x-signature', signature) : call)
          .send(body)
          .expect(401);
        expect(apiErrorSchema.parse(response.body).error).toBe('UNAUTHORIZED');
      }
      expect(ctx.repository.all()).toHaveLength(0);
    });

    it('accepts a body signed with the secret', async () => {
      ctx = await createTestApp({ env: { WEBHOOK_SECRET: secret } });
      const body = JSON.stringify(validPayload);

      await request(ctx.app.getHttpServer())
        .post(WEBHOOK)
        .set('content-type', 'application/json')
        .set('x-signature', signWebhookBody(body, secret))
        .send(body)
        .expect(202);
    });
  });
});
