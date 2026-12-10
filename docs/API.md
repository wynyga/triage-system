# API Contract

Source of truth for request and response shapes: [`packages/contracts`](../packages/contracts/src).
This document describes routes, status codes and behaviour. If this file and the Zod schemas
disagree, the schemas win and this file must be fixed.

- Base URL (local): `http://localhost:3000/api`
- Content type: `application/json`
- Timestamps: ISO 8601 strings in UTC (`2026-11-30T10:00:00.000Z`)
- Webhook payload fields are `snake_case` (defined by the sender). Every other body is `camelCase`.
- Every non-2xx response uses `ApiError`: `{ statusCode, error, message, details? }`.

## Endpoints

| Method | Path                                | Request                           | Success                                                                              | Errors                                                                                        |
| ------ | ----------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| POST   | `/webhooks/incoming-message`        | `IncomingMessagePayload`          | `202 IncomingMessageAck` (`status: "accepted"`), or `200` with `status: "duplicate"` | `400 VALIDATION_ERROR`, `401 UNAUTHORIZED` (bad signature, only when `WEBHOOK_SECRET` is set) |
| GET    | `/messages`                         | query `ListMessagesQuery`         | `200 MessageListResponse`                                                            | `400 VALIDATION_ERROR`                                                                        |
| GET    | `/messages/:id`                     | `id` = internal UUID              | `200 MessageView`                                                                    | `404 NOT_FOUND`                                                                               |
| PATCH  | `/messages/:id/triage`              | `OverrideCategoryRequest`         | `200 MessageView`                                                                    | `400`, `404`, `409 CONFLICT` (triage still `pending`)                                         |
| POST   | `/messages/:id/syncs/:target/retry` | `target` = `notion` \| `whatsapp` | `202 MessageView` (that sync back to `pending`)                                      | `400` (unknown target), `404`, `409 CONFLICT` (sync is not `failed`)                          |
| GET    | `/metrics/overview`                 | none                              | `200 MetricsOverview`                                                                | none                                                                                          |
| GET    | `/health`                           | none                              | `200 HealthResponse`                                                                 | `503 HealthResponse` (`status: "degraded"`) when a dependency is down                         |

### Notes per endpoint

**Webhook.** The handler validates, stores the raw payload, enqueues triage and returns at once.
It never waits for the LLM or for a third party. `message_id` is the idempotency key: a repeat
delivery returns the existing record with `200 duplicate` and does not enqueue anything.
Optional signature: when `WEBHOOK_SECRET` is set, the sender must send
`X-Signature: sha256=<hex HMAC-SHA256 of the raw body>`.

**List messages.** Sorted by `receivedAt` descending. `urgency` and `category` filters combine
with AND. Messages with `triage.status = pending` are included but never match an urgency or
category filter.

**Override category.** Changes only `category`. Sets `triage.source = "manual"` and
`triage.overriddenAt`. It does not re-run the LLM and does not trigger syncs again.

**Retry sync.** Allowed only when that sync's status is `failed`. Resets it to `pending`,
re-enqueues it, and returns immediately. The dashboard polls for the result.

**Metrics.** `byCategory` and `byUrgency` always contain every enum key (0 when empty).
Pending messages are counted in `totalMessages` and `pendingTriageCount` only.

## Processing flow

```
POST webhook ─► validate ─► store message (triage pending, syncs pending)
                         └► enqueue "triage" job ─► 202

triage job:  LLM ─► parse + validate (triageOutputSchema)
               ├─ valid    ─► save, source = llm
               └─ invalid  ─► save fallback (General Inquiry / Neutral / Medium), source = fallback
             urgency High|Critical ─► enqueue "sync" job per target
             otherwise             ─► both syncs = skipped

sync job (per target): call mock service with timeout
   ├─ 2xx                   ─► success, store externalRef
   ├─ 429 / 5xx / timeout   ─► retry with exponential backoff + jitter (honour Retry-After)
   ├─ other 4xx             ─► failed at once (not retryable)
   └─ attempts exhausted    ─► failed, lastError stored; operator can retry from dashboard
```

A failure in one target never blocks the other target, and never changes the triage result.

## Third-party mock services

`mock-services` (port 4000) stands in for Notion and the WhatsApp Business API. Paths follow the
real APIs closely enough for the clients to be swapped later.

| Method | Path                    | Body                                                                                                     | Success                |
| ------ | ----------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------- |
| POST   | `/notion/v1/pages`      | `{ title, properties: { messageId, category, urgency, sentiment, summary, customerName, senderPhone } }` | `200 { id, url }`      |
| POST   | `/whatsapp/v1/messages` | `{ to, text }`                                                                                           | `200 { messageId }`    |
| GET    | `/health`               | none                                                                                                     | `200 { status: "ok" }` |

Failure injection, for tests and demos:

- `MOCK_FAILURE_RATE` (0..1): share of requests that fail at random with 429, 500 or a hang.
- Header `X-Mock-Fail: 429 | 500 | timeout` forces one outcome for one request.
- A 429 response includes `Retry-After: <seconds>`.

## Environment variables

See [`.env.example`](../.env.example).
