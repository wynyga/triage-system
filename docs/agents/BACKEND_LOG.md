# Backend Log (`feat/backend`)

Short and honest notes for `AI_USAGE.md` and the integration step.

## What was built

- `backend/`: NestJS 12 (ESM) API and BullMQ workers in one process. Prisma 7 + PostgreSQL,
  queues `triage` and `sync` on Redis. Modules: `messages` (domain / application /
  infrastructure / presentation), `metrics`, `health`.
- `mock-services/`: Express 5 mock of Notion and WhatsApp with failure injection.
- `tests/backend/`: 130 tests (unit, e2e with Supertest, mock-services). No Docker needed.
- `backend/Dockerfile`, `mock-services/Dockerfile` (multi-stage, `node:24-alpine`, non-root).

## Decisions the brief left open

- **Retry ownership: application layer, in the job.** `SyncIntegration` runs delivery through a
  `RetryExecutor` port, implemented by `shared/retry/RetryPolicy` (exponential backoff, full
  jitter, `Retry-After` honoured, every wait capped at 30 s). Each attempt is written to the
  database before the next one. Sync jobs use BullMQ `attempts: 1`, so only one retry layer
  exists. Trade-off: a worker slot is held during backoff (bounded and small here).
- **Triage jobs: BullMQ `attempts: 3`**, for infrastructure errors only (LLM failures never fail
  the job; they become the fallback). After the last attempt the triage is marked `failed`.
- **A crashed sync job** (e.g. database down) is marked `failed` by the worker's `failed`
  handler, so an operator can retry it instead of it staying `pending` forever.
- **Finished jobs are removed from Redis** (`removeOnComplete/Fail: true`). Postgres is the
  source of truth, and removal frees the job id so a manual retry can queue it again.
- **Job ids:** `sync:<messageId>:<target>` as specified. Triage uses `triage-<messageId>`,
  because BullMQ rejects custom ids containing `:` unless they have exactly three parts.
- **Escalation reads stored state:** after saving the result, `TriageMessage` queues only the
  syncs that are still `pending`. A re-run (crash, stalled job) neither calls the LLM again
  nor double-queues; job ids make enqueueing idempotent anyway.
- **WhatsApp starts 2 s after Notion** (`AUTO_REPLY_HEAD_START_MS`), so in the normal case the
  reply contains the ticket number. It never waits for Notion to succeed.
- **Attempts are cumulative** across manual retries. A manual retry and a success clear
  `lastError`.
- **Mock LLM results are stored as `source = llm`** with `model = mock-keyword-rules`: the mock
  plays the LLM role and its JSON goes through the same parser. A message containing
  `[mock:invalid]` makes the mock return garbage, to demo the fallback path.
- **Fallback values:** General Inquiry / Neutral / Medium plus a fixed "review manually"
  summary. Medium never escalates, so a broken LLM cannot spam Notion or WhatsApp.
- **Parser is lenient where it is safe:** case- and punctuation-insensitive enums, capitalised
  keys, summary cut to 2 sentences and 500 characters instead of rejected.
- **`LLM_PROVIDER=auto` with a key means `openai`.** Use `openrouter` / `gemini` explicitly for
  those. Default models when `LLM_MODEL` is empty: `gpt-4.1-mini`, `openai/gpt-4.1-mini`,
  `gemini-2.5-flash`. The Gemini key goes in the `x-goog-api-key` header, never in the URL.
- **IDs:** a non-UUID `:id` is a 404 (it cannot exist); an unknown `:target` is a 400.
- **Raw payload:** the webhook stores the request body as received (before trimming and before
  unknown fields are stripped) in `rawPayload`.
- **Enqueue failure after the insert** returns 500. The message is stored; the sender's retry
  re-queues it (see review follow-up), and a startup hook (`PendingWorkRecovery`) re-queues
  pending triage and the pending syncs of escalated messages.
- **Health** uses its own lazily connected ioredis client with the offline queue disabled, so
  `GET /api/health` answers in milliseconds when Redis is down (503 `degraded`).
- **Env loading:** `main.ts`, `prisma.config.ts` and mock-services load the repo-root `.env`
  with `process.loadEnvFile` when it exists (no dotenv dependency). Real env vars win.
  `main.ts` validates the env before booting Nest, so a bad value prints one clear message.
- **Prisma enums use identifiers** (`BugTechnicalIssue`); the repository maps them to contract
  strings. `TriageResult` uses `messageId` as its primary key (strict 1:1).
- **Use cases are plain classes** built by factory providers in the module; only adapters,
  controllers and processors carry Nest decorators.

## Deviations from the brief

- **E2E helper loads the Nest modules dynamically.** `tests/backend/support/test-app.ts` imports
  `AppModule`, `configureApp` and `MessagesQueueModule` through a non-literal `import()`.
  Reason: `tests/tsconfig.json` (frozen) has no `experimentalDecorators`, so a static import
  makes `pnpm typecheck` check the decorated backend sources under TC39 decorator rules and
  fail (TS1206, TS1241). Vitest itself compiles them correctly with SWC. See requested change 1.
- **`prisma` is a runtime dependency** of `@triage/backend`: the container runs
  `prisma migrate deploy` before start, as the brief asks.
- **`dev` uses the Nest CLI** (`nest start --watch`, `@nestjs/cli` dev dependency): `tsx` and
  esbuild do not emit decorator metadata.
- Extra tests beyond the minimum (messages API e2e, operator actions, config, fetch wrapper).

## Requested changes to frozen files (not made)

1. `tests/tsconfig.json`: add `"experimentalDecorators": true` and
   `"emitDecoratorMetadata": true`. Then `test-app.ts` can use static imports again. Harmless
   for the frontend and contracts tests.
2. `.prettierignore`: add `backend/src/generated`. Prettier does not read `backend/.gitignore`,
   so `pnpm format:check` reports the generated Prisma client after every `prisma generate`.
   (`pnpm lint` is fine: the generated files carry `eslint-disable`.)

No contract or environment variable changes are needed.

## Bugs and wrong assumptions caught in my own code

- **BullMQ job id:** `triage:<id>` would throw "Custom Id cannot contain :". Found by reading
  BullMQ 6 source (`job.js` validation) before the first run.
- **`prisma/config` `env()` throws when the variable is missing**, which would break
  `prisma generate` on postinstall and in Docker (no database needed there). Used
  `process.env.DATABASE_URL` instead.
- **Queue `defaultJobOptions` replace the `forRoot` ones** rather than merging, so the removal
  options were moved into each queue's options.
- **`Module({...})(class X {})` returns `undefined`** (legacy class decorators return void), so
  `overrideModule().useModule()` failed with "Nest cannot create the module instance".
  Fixed by decorating a named class and passing the class.
- **Typecheck of tests failed** under TC39 decorator rules (see deviations).
- **Dynamic `import()` with a relative template string** was resolved against the Vite root
  (`/backend/src/...`), not the importing file. Fixed with an absolute path from
  `import.meta.url`.
- **Live run showed the WhatsApp reply never had a ticket number** (both jobs ran in the same
  millisecond). Added the 2 s head start.
- **Layering:** the shared exception filter imported the messages domain errors. Moved the
  base classes (`NotFoundError`, `ConflictError`) to `shared/errors`.
- **First design of `TriageMessage`** returned early when the triage was not pending, which
  would lose the sync enqueue if the job crashed between saving and queueing. Changed to
  derive escalation from stored state.
- **A parser test expectation was wrong:** `[ {...} ]` is accepted because the first object is
  extracted; the test now covers a wrongly shaped object instead.
- **Redis outage logs:** BullMQ printed multi-line `AggregateError` dumps per reconnect; added
  one-line `error` worker handlers.
- **Fail-fast config** surfaced as a Nest DI stack trace; now validated in `main.ts` first.

## For the integration step

- Build context is the repo root: `docker build -f backend/Dockerfile .` (same for
  mock-services). Each Dockerfile has its own `Dockerfile.dockerignore` next to it (BuildKit,
  default in Compose v2); no root `.dockerignore` is needed.
- **backend** service env: `DATABASE_URL` (host `postgres`), `REDIS_URL=redis://redis:6379`,
  `NOTION_API_URL=http://mock-services:4000/notion`,
  `WHATSAPP_API_URL=http://mock-services:4000/whatsapp`, `PORT`, `CORS_ORIGIN` (the frontend
  origin, e.g. `http://localhost:5173`), `WEBHOOK_SECRET`, `LLM_*`, `INTEGRATION_*`.
  It runs `prisma migrate deploy` on start, so it should `depends_on` postgres with
  `condition: service_healthy` (`pg_isready`). The image has a `HEALTHCHECK` on
  `/api/health` (503 when Postgres or Redis is down).
- **mock-services** env: `MOCK_PORT`, `MOCK_FAILURE_RATE`, `INTEGRATION_TIMEOUT_MS` (a
  simulated timeout hangs for twice that, then answers 504). Image `HEALTHCHECK` on `/health`.
- One backend process serves HTTP and runs both workers (concurrency 5 each). `CMD` uses
  `exec`, so SIGTERM reaches Node: workers finish their jobs, then Prisma disconnects.
- Local development: `pnpm install` (runs `prisma generate`), `pnpm build:contracts`,
  `cp .env.example .env`, start Postgres and Redis, then
  `pnpm --filter @triage/backend prisma:deploy`, `pnpm dev:mocks`, `pnpm dev:backend`.
- Frontend notes: every route is under `/api`. A manual retry returns `202` with that sync
  `pending`; poll `GET /messages/:id`. Syncs of an escalated message become `pending` right
  after triage; WhatsApp completes about 2 s after Notion.

## Verified by hand (Docker, then cleaned up)

- Local processes against Postgres 18 + Redis 8 containers: happy path, duplicate, 400s, fallback
  (`[mock:invalid]`), 100% mock failures -> both syncs `failed` with `lastError`, manual retry
  -> `success`, 409s, override, filters, metrics, `/health` 503 within ~80 ms with Redis down.
- Both images build; containers run as `node`. The backend container applied the migration,
  processed an escalated message (reply carried the ticket number) and stopped on SIGTERM in
  0.4 s with exit code 0. First start takes ~10 s (Prisma CLI startup before `migrate deploy`).

## Not verified

- Real OpenAI / OpenRouter / Gemini calls (no API key here); only the mock provider ran live.
- `nest start --watch` reload loop; `nest start` (build + run) was checked.

## Review follow-up (orchestrator, after the agent finished)

The review found that a database write followed by a failed enqueue (Redis down at that moment)
could leave work `pending` with no job, with no way out short of a restart or at all. Fixed,
with tests:

- **Webhook retry after a failed enqueue**: a duplicate delivery whose triage is still
  `pending` now queues triage again (idempotent by job id). Before, the sender's retry got
  `200 duplicate` and the message stayed pending until the next restart.
- **Manual retry that cannot be queued**: the sync goes back from `pending` to `failed` with
  `lastError = "Retry could not be queued: ..."`, and the request still fails. Before, the sync
  stayed `pending` forever and the dashboard's Retry answered 409.
- **Startup recovery covers syncs**: `RecoverPendingTriage` became `RecoverPendingWork`; it also
  re-queues `pending` syncs of messages with a completed High/Critical triage
  (`findPendingSyncsOfEscalatedMessages`). The Prisma query was checked against a real
  Postgres 18 container, not only through the in-memory repository.
- **Prompt tag spoofing**: tags named `customer_message` inside the customer text are now
  neutralised in any case and spacing (`</Customer_Message >`, `<CUSTOMER_MESSAGE>`), not only
  the exact lowercase closing tag.
