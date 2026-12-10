# Smart Customer Feedback & Incident Triage System

Customer messages arrive through a messaging webhook (simulated WhatsApp). An LLM classifies each
one by category, sentiment and urgency and writes a short actionable summary. High and Critical
messages are escalated: an incident ticket is created in a workspace (simulated Notion) and the
customer gets an automatic WhatsApp reply. Operators watch everything from a React dashboard,
correct a category by hand, and retry a sync that failed.

| Part                                      | Where                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------- |
| A. Backend & AI orchestration             | [`backend/`](backend), [`mock-services/`](mock-services)                                          |
| B. Monitoring dashboard                   | [`frontend/`](frontend)                                                                           |
| C. Laravel code review & regression check | [`REVIEW_NOTES.md`](REVIEW_NOTES.md)                                                              |
| D. Tests, Docker, AI usage                | [`tests/`](tests), [`docker-compose.yml`](docker-compose.yml), [`docs/ai-usage/`](docs/ai-usage/) |

## Quick start (Docker)

Requirements: Docker with Compose v2. Nothing else is needed on the host.

```bash
cp .env.example .env          # optional: every value has a default
docker compose up --build -d
```

| Service                | URL                                               |
| ---------------------- | ------------------------------------------------- |
| Dashboard              | http://localhost:8080                             |
| Backend API            | http://localhost:3000/api (health: `/api/health`) |
| Mock Notion & WhatsApp | http://localhost:4000                             |

Send sample messages (needs Node.js 24 on the host), then watch the dashboard update:

```bash
node scripts/send-sample-messages.mjs
```

Or send one by hand:

```bash
curl -X POST http://localhost:3000/api/webhooks/incoming-message \
  -H 'Content-Type: application/json' \
  -d '{"message_id":"MSG-2026-001","sender_phone":"+6281234567890","customer_name":"Budi Santoso","message_text":"Aplikasi selalu force close saat saya klik tombol bayar!","timestamp":"2026-11-30T10:00:00Z"}'
```

The first start takes about a minute to build the images; the backend applies database
migrations itself. Stop with `docker compose down` (add `-v` to delete the data).

### What to try

- **Escalation**: "force close ... tombol bayar" becomes High and "saldo terpotong dua kali"
  Critical. Their Notion tickets and WhatsApp replies appear as sync badges within a few
  seconds; the reply quotes the ticket number. Polite questions and feature requests stay Low
  and are not escalated.
- **Failures and retries**: the mock services fail 30% of requests at random (429, 500 or a
  timeout). The backend retries with backoff; a sync that still fails shows its error and a
  **Retry** button. To see that path, set `MOCK_FAILURE_RATE=1` in `.env` and run
  `docker compose up -d mock-services`: new escalations end `failed` after 4 attempts. Set it
  back to `0`, apply the same command, and press **Retry**.
- **AI fallback**: the sample with `[mock:invalid]` makes the mock LLM return garbage; the
  message is still stored with safe defaults and marked "AI fallback".
- **Manual override**: "Edit category" on any analysed message; it is then marked "Edited".
- **Duplicate webhook**: sending the same `message_id` twice returns `200` with
  `status: "duplicate"` and processes nothing again.

### Using a real LLM

Without an API key the backend uses a deterministic keyword mock, so the system runs offline.
To use a real model, set in `.env` and restart the backend (`docker compose up -d backend`):

```dotenv
LLM_PROVIDER=openai        # or openrouter, gemini; "auto" picks openai when a key is set
LLM_API_KEY=...
LLM_MODEL=gpt-4.1-mini     # e.g. openai/gpt-4.1-mini (openrouter), gemini-2.5-flash (gemini)
```

## Architecture

```
                         ┌──────────────────────── backend (NestJS) ────────────────────────┐
 WhatsApp     POST       │  Webhook ──► validate ──► Postgres: message,                     │
 (simulated) ─webhook──► │  controller   (Zod)       triage=pending, syncs=pending          │
                         │      │                                                           │
                         │      └─ enqueue ──► Redis ──► triage worker ──► LLM adapter      │
                         │         (202 at once)   (BullMQ)    │        (OpenAI / Gemini /  │
                         │                                     │         OpenRouter / mock) │
                         │                                     ▼                            │
                         │                          parse + validate output                 │
                         │                          (fallback on bad output)                │
                         │                                     │ High / Critical            │
                         │                                     ▼                            │
                         │                     sync worker: one job per target ─────────────┼──► Notion (mock)
                         │                     timeout, retry + backoff, Retry-After ───────┼──► WhatsApp (mock)
                         │                                                                  │
 Dashboard ◄── /api ──── │  REST: list + filter, metrics, override category, retry sync     │
 (React, nginx)          └──────────────────────────────────────────────────────────────────┘
```

Key decisions:

- **The webhook never waits for the LLM or a third party.** It stores the message and returns
  `202`; work continues in BullMQ workers. A slow or failing provider cannot slow down
  ingestion. (The same concern is the core of the Laravel review in `REVIEW_NOTES.md`.)
- **Postgres is the source of truth; Redis only carries jobs.** Every state change is written
  with a compare-and-set update, so a job that runs twice does nothing twice: a sync that
  already succeeded is never sent again, and `message_id` makes webhook deliveries idempotent.
  If a job is lost (Redis down at the wrong moment), a repeat webhook or the next start
  re-queues it.
- **The LLM output is untrusted.** The parser strips code fences, finds the JSON, matches enum
  values leniently, trims the summary to two sentences and validates with Zod. Anything else
  stores safe defaults (`General Inquiry` / `Neutral` / `Medium`, `source = fallback`).
  The customer text is wrapped in tags and treated as data, as a prompt-injection defence.
- **One retry layer.** Each sync job retries transient errors (timeout, network, 429, 5xx)
  with exponential backoff and full jitter, honouring `Retry-After`; other 4xx fail at once.
  Every attempt is recorded, and an exhausted sync can be retried from the dashboard.
- **One contract for both sides.** `packages/contracts` holds the Zod schemas and types. The
  backend validates requests with them; the dashboard validates responses with them, so a
  mismatch fails loudly in one place.
- **Clean architecture in the backend.** `domain` (entities, ports, no framework) ←
  `application` (use cases as plain classes) ← `infrastructure` (Prisma, BullMQ, HTTP, LLM
  adapters) and `presentation` (controllers). Use cases are tested with in-memory fakes.

Routes, status codes and the processing flow in detail: [`docs/API.md`](docs/API.md).

## Repository layout

```
.
├── backend/              NestJS 12 API + BullMQ workers, Prisma schema and migrations
├── frontend/             React 19 dashboard (Vite, TanStack Query, Tailwind), nginx config
├── mock-services/        Express 5 mocks of Notion and WhatsApp with failure injection
├── packages/contracts/   Shared Zod schemas, enums and DTO types
├── tests/                Vitest projects: contracts, backend (unit + e2e), frontend
├── scripts/              send-sample-messages.mjs
├── docs/
│   ├── API.md            Routes, status codes, processing flow, mock APIs
│   ├── WORKING_AGREEMENT.md, agents/   How the parallel AI-assisted build was organised
├── docker-compose.yml    postgres, redis, mock-services, backend, frontend
├── docker-compose.dev.yml  publishes Postgres and Redis for local development
├── .env.example          Every environment variable, documented
└── REVIEW_NOTES.md       Part C
```

## Tech stack

| Layer    | Choice                                                                                    |
| -------- | ----------------------------------------------------------------------------------------- |
| Runtime  | Node.js 24 LTS, TypeScript 6 (strict), pnpm workspaces                                    |
| Backend  | NestJS 12, Prisma 7 + PostgreSQL 18, BullMQ 6 + Redis 8, Zod 4                            |
| AI       | OpenAI-compatible (OpenAI, OpenRouter) or Gemini over `fetch`; keyword mock without a key |
| Frontend | React 19, Vite 8, TanStack Query 5, Tailwind CSS 4, MSW 3 for offline development         |
| Tests    | Vitest 5 (SWC for NestJS decorators), Supertest, Testing Library, MSW                     |
| Delivery | Multi-stage Dockerfiles, non-root containers with health checks                           |

## Local development (without Docker for the apps)

Requirements: Node.js 24 and pnpm 9 (`corepack enable`).

```bash
pnpm install                         # also runs `prisma generate`
pnpm build:contracts                 # the apps import the compiled contracts
cp .env.example .env
# Publish Postgres and Redis on localhost (or use your own):
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis
pnpm --filter @triage/backend prisma:deploy

pnpm dev:mocks                       # http://localhost:4000
pnpm dev:backend                     # http://localhost:3000/api
pnpm dev:frontend                    # http://localhost:5173
```

The dashboard also runs with no backend at all, on fake data served by Mock Service Worker:
set `VITE_ENABLE_MSW=true` in `.env`, then `pnpm dev:frontend`.

## Testing

```bash
pnpm build:contracts
pnpm test                 # all 201 tests (contracts, backend, frontend)
pnpm test:backend         # one project; also test:frontend
pnpm --filter @triage/tests test:coverage
```

The tests need no database, Redis or network: the backend use cases run against in-memory
fakes, the e2e tests boot the real Nest application with the repository and queues replaced,
and the dashboard tests run against MSW. The three areas the brief asks for:

| Required                                         | Tests                                                                                                                                                                                                                                                                   |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Webhook payload validation (success and failure) | `tests/contracts/webhook.test.ts`, `tests/backend/e2e/webhook.e2e.test.ts` (202, 400 with field details, 200 duplicate, 401 bad signature)                                                                                                                              |
| Parsing the AI triage output                     | `tests/backend/unit/triage-output-parser.test.ts` (fences, prose, wrong case, unknown enums, long summaries, truncated or garbage output)                                                                                                                               |
| Fallback when an external API fails              | `tests/backend/unit/retry-policy.test.ts`, `sync-integration.use-case.test.ts`, `triage-message.use-case.test.ts` (429 with `Retry-After`, 500, timeout, non-retryable 4xx, attempts exhausted, one target failing without affecting the other, LLM failure → fallback) |

Quality checks:

```bash
pnpm lint
pnpm typecheck
pnpm format:check
```

## Configuration

All variables are documented in [`.env.example`](.env.example). The most useful ones:

| Variable                   | Default | Purpose                                                             |
| -------------------------- | ------- | ------------------------------------------------------------------- |
| `LLM_PROVIDER`             | `auto`  | `auto`, `openai`, `openrouter`, `gemini` or `mock`                  |
| `LLM_API_KEY`, `LLM_MODEL` | empty   | Real LLM credentials and model                                      |
| `MOCK_FAILURE_RATE`        | `0.3`   | Share of mock Notion/WhatsApp calls that fail                       |
| `INTEGRATION_MAX_ATTEMPTS` | `4`     | Attempts per sync, including the first                              |
| `INTEGRATION_TIMEOUT_MS`   | `5000`  | Timeout per third-party call                                        |
| `WEBHOOK_SECRET`           | empty   | When set, the webhook requires `X-Signature: sha256=<HMAC of body>` |

## Known limitations

- Notion and WhatsApp are mocks with the same request shape as the real APIs; swapping in the
  real clients means implementing the two gateway ports.
- The dashboard has no authentication; it is meant for an internal network.
- Real LLM providers were implemented against their documented APIs but exercised here only
  with the mock provider (no API key was available during development).

## AI usage

This project was built with Claude Code, including two AI agents working in parallel on the
backend and the frontend. Each session is recorded in [`docs/ai-usage/`](docs/ai-usage/): the
prompts, what was produced, the bugs found in AI-written code, and how it was verified.

| #   | Session                                  | Record                                                                         |
| --- | ---------------------------------------- | ------------------------------------------------------------------------------ |
| 1   | Brief analysis and monorepo plan         | [01-analysis-and-plan.md](docs/ai-usage/01-analysis-and-plan.md)               |
| 2   | Monorepo foundation and shared contracts | [02-foundation-and-contracts.md](docs/ai-usage/02-foundation-and-contracts.md) |
| 3   | Parallel build by two agents             | [03-parallel-build.md](docs/ai-usage/03-parallel-build.md)                     |
| 4   | Laravel code review (Part C)             | [04-laravel-review.md](docs/ai-usage/04-laravel-review.md)                     |
| 5   | Review of the agents' output and fixes   | [05-review-and-fixes.md](docs/ai-usage/05-review-and-fixes.md)                 |
| 6   | Integration, Docker and end-to-end check | [06-integration-and-docker.md](docs/ai-usage/06-integration-and-docker.md)     |
