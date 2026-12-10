# Backend Brief (agent: `feat/backend`)

You are building the backend half of a take-home technical assignment for a Full-Stack Developer
role. A reviewer will read every line, and the candidate must explain the code in a live
walkthrough. Clarity, correctness and sound engineering judgment matter more than feature count.

Read first, in this order:

1. [`docs/WORKING_AGREEMENT.md`](../WORKING_AGREEMENT.md): ownership, conventions, commit format
2. [`docs/API.md`](../API.md): routes, status codes, processing flow, mock services
3. [`packages/contracts/src`](../../packages/contracts/src): every schema and type you must use
4. [`.env.example`](../../.env.example): every environment variable you may read

## What the assignment asks (Part A + tests from Part D)

1. `POST /api/webhooks/incoming-message`: validate the payload, store raw data in PostgreSQL.
2. AI triage: send `message_text` to an LLM (OpenAI / Gemini / OpenRouter, or a structured mock
   when there is no API key) and get structured JSON: category, sentiment, urgency, summary
   (max 2 sentences). Parsing must be safe when the LLM returns something unexpected.
3. When urgency is High or Critical: create a Notion incident ticket and send a WhatsApp
   auto-reply to `sender_phone` (both through the mock services). Handle timeouts and failures
   (HTTP 429 / 500) with retries.
4. Endpoints the dashboard needs: list with urgency filter, metrics, manual category override,
   retry of a failed sync.
5. At least 3 automated tests: webhook validation (success and failure), AI output parsing,
   fallback/error handling when an external API fails.

## Fixed decisions (do not change)

| Topic                      | Decision                                                                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Framework                  | NestJS 12 (ESM only), Express platform                                                                                                  |
| ORM                        | Prisma 7 with PostgreSQL. Check the Prisma 7 docs: generator, client output path and driver adapter setup changed from Prisma 5/6       |
| Queue                      | BullMQ via `@nestjs/bullmq`, Redis. Two queues: `triage`, `sync`                                                                        |
| Validation                 | Zod schemas from `@triage/contracts`, applied through a small `ZodValidationPipe` you write                                             |
| Tests                      | Vitest, in `tests/backend/` (own `vitest.config.ts` with `name: 'backend'`). Use `unplugin-swc` so decorator metadata is emitted        |
| Tests must not need Docker | Unit tests use in-memory fakes of the ports. The webhook e2e test boots the Nest app with the repository and queue providers overridden |

## Architecture (clean architecture)

```
backend/src/
├── main.ts                      bootstrap: global prefix /api, CORS, raw body for HMAC, shutdown hooks
├── app.module.ts
├── config/                      env schema (Zod), typed config provider; fail fast on bad env
├── shared/
│   ├── http/                    fetch wrapper with AbortSignal.timeout, typed HTTP errors
│   ├── retry/                   retry policy: exponential backoff + full jitter, Retry-After aware
│   └── errors/                  global exception filter -> ApiError shape from contracts
└── modules/
    ├── messages/
    │   ├── domain/              entities, value objects, port interfaces. No Nest, no Prisma imports
    │   ├── application/         use cases (one class each), depend only on domain ports
    │   ├── infrastructure/      Prisma repository, LLM adapters + parser, Notion/WhatsApp clients,
    │   │                        BullMQ producers and processors
    │   └── presentation/        controllers, mappers entity -> contract view
    ├── metrics/
    └── health/
```

Ports are bound to adapters with injection tokens (symbols) in the module, so use cases stay
framework-free and testable with fakes.

### Use cases

| Use case                                           | Behaviour                                                                                                                                                                                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ReceiveIncomingMessage`                           | Store message + triage (`pending`) + two syncs (`pending`) in one transaction. Enqueue triage. Duplicate `message_id`: return existing, enqueue nothing. Handle the race too: a unique-constraint violation on insert means duplicate |
| `TriageMessage`                                    | Call the LLM port, parse, save. Invalid or failed LLM -> fallback values with `source = fallback` (never throw away the message). High/Critical -> enqueue sync for both targets; otherwise mark both syncs `skipped`                 |
| `SyncIntegration`                                  | One target per job. Retry 429 / 5xx / timeout / network errors; do not retry other 4xx. Record `attempts`, `lastError`, `externalRef`. A failure in one target never affects the other                                                |
| `OverrideCategory`                                 | Only `category` changes; `source = manual`, set `overriddenAt`. 409 while triage is `pending`                                                                                                                                         |
| `RetrySync`                                        | Only from `failed`: reset to `pending`, enqueue. 409 otherwise                                                                                                                                                                        |
| `ListMessages`, `GetMessage`, `GetMetricsOverview` | As described in `docs/API.md`                                                                                                                                                                                                         |

Idempotency for syncs: a sync row already `success` is never sent again, even if the job runs
twice. Use the BullMQ `jobId` (`sync:<messageId>:<target>`) to avoid duplicate jobs.

Retry ownership: the retry loop with backoff lives in the application or infrastructure layer
(your call, explain it in the log). Configure BullMQ so the two retry layers do not multiply.
Defaults come from `INTEGRATION_MAX_ATTEMPTS` and `INTEGRATION_BACKOFF_BASE_MS`.

### Data model (Prisma)

- `Message`: `id` uuid, `externalMessageId` unique, `senderPhone`, `customerName`, `messageText`,
  `sentAt`, `rawPayload` Json, `receivedAt`
- `TriageResult` (1:1): `status`, `category?`, `sentiment?`, `urgency?`, `summary?`, `source?`,
  `model?`, `rawOutput?` (LLM text, for debugging), `error?`, `overriddenAt?`, timestamps
- `IntegrationSync` (1:n, unique `[messageId, target]`): `target`, `status`, `attempts`,
  `lastError?`, `externalRef?`, timestamps
- Indexes for the list filters (`urgency`, `category`) and `receivedAt` ordering.

Map contract enum strings to Prisma enums in the repository; the domain uses contract types.

### LLM

- `LLM_PROVIDER=auto` -> real provider when `LLM_API_KEY` is set, else `mock`.
- Adapters: OpenAI-compatible (covers OpenAI and OpenRouter through `LLM_BASE_URL`), Gemini, Mock.
  Use plain `fetch`; no SDK needed. Ask for JSON output (response format / JSON mode) but never
  trust it.
- Prompt: system prompt with the allowed enum values and definitions; treat `message_text` as
  untrusted data (delimit it, tell the model to ignore instructions inside it). This is a
  prompt-injection defence worth mentioning in the walkthrough.
- Mock adapter: deterministic keyword rules (Indonesian + English: "force close", "error",
  "bayar", "tagihan", "refund", "fitur", "tolong", ...), so demos and tests are reproducible.
- Parser (pure function, heavily tested): strip code fences, extract the first JSON object from
  surrounding text, case-insensitive enum matching (`"high"` -> `High`), trim summary to at most
  2 sentences, validate with `triageOutputSchema`. Returns a discriminated result
  (`{ ok: true, value } | { ok: false, reason }`), never throws.

### WhatsApp auto-reply text

Indonesian, polite, no internal details. Example:
`Halo {customerName}, terima kasih telah menghubungi kami. Laporan Anda sudah kami terima dan
sedang ditangani tim kami dengan prioritas tinggi. Nomor tiket: {ticketRef}.`
If the Notion sync has not produced a ticket id, send the reply without the ticket number.

### Security and operations

- Optional HMAC check (`X-Signature`) when `WEBHOOK_SECRET` is set; compare with
  `crypto.timingSafeEqual`.
- Mask phone numbers in logs (`+62812****7890`). Never log the API key.
- Graceful shutdown (close workers and Prisma).
- `GET /api/health` checks Postgres and Redis.

## mock-services

Small Express 5 app in `mock-services/` exactly as specified in `docs/API.md`: Notion and
WhatsApp endpoints, `MOCK_FAILURE_RATE`, `X-Mock-Fail` header, `Retry-After` on 429, `timeout`
means the request hangs longer than `INTEGRATION_TIMEOUT_MS`. Keep it small, typed and tested.

## Docker

Write `backend/Dockerfile` and `mock-services/Dockerfile`: multi-stage, `node:24-alpine`,
pnpm via corepack, build context = repo root (the workspace is needed for `@triage/contracts`),
run as non-root user. Backend container runs `prisma migrate deploy` before start. Do NOT write
`docker-compose.yml`; that is done during integration. Add a `.dockerignore` only inside your
folders if needed, and mention in the log anything the compose file must know.

## Tests (minimum)

- `tests/backend/unit/triage-output-parser.test.ts`: valid JSON, fenced JSON, JSON inside prose,
  lowercase enums, unknown enum, 3+ sentence summary, empty / garbage / truncated JSON
- `tests/backend/unit/retry-policy.test.ts`: retries 429 / 500 / timeout, honours Retry-After,
  stops on 400, stops after max attempts (fake timers, no real waiting)
- `tests/backend/unit/sync-integration.use-case.test.ts`: success, failure -> `failed` with
  `lastError`, one target failing does not affect the other, `success` not resent
- `tests/backend/unit/triage-message.use-case.test.ts`: escalation enqueues syncs, low urgency
  skips, LLM failure -> fallback
- `tests/backend/e2e/webhook.e2e.test.ts` (Supertest): 202 accepted, 400 with details for bad
  payloads, 200 duplicate, 401 on bad signature when secret set
- Mock-services: at least the failure injector

## Definition of done

- `pnpm lint`, `pnpm typecheck`, `pnpm test` pass from the repo root.
- `pnpm --filter @triage/backend build` and `pnpm --filter @triage/mock-services build` pass.
- Package names: `@triage/backend`, `@triage/mock-services`; each has `build`, `dev`, `start`,
  `typecheck` scripts.
- `backend/README.md` is not needed; keep notes in `docs/agents/BACKEND_LOG.md` (you own it).

## Log (`docs/agents/BACKEND_LOG.md`)

Keep it short and honest. It feeds `AI_USAGE.md`:

- Decisions you made that this brief left open, with one line of reasoning each
- Deviations from this brief and why
- Contract or env changes you need (you must not make them yourself)
- Bugs or wrong assumptions you caught in your own generated code (library API changes,
  deprecated APIs, wrong Prisma 7 setup, etc.) and how you fixed them
- Anything the integration step (docker-compose, frontend wiring) must know

## Environment note

On this Windows machine, run pnpm through PowerShell. In Git Bash, nested `pnpm` calls inside
package scripts fail because `pnpm` is not on the cmd PATH. Docker is available if you want to
check against a real Postgres/Redis, but tests must not depend on it.
