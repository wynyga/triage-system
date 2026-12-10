# AI session 6: Integration, Docker and end-to-end check

- **Tool:** Claude Code (VS Code extension), model Claude Opus 5.5
- **Date:** 2026-12-10
- **Goal:** Phase 2. Merge both branches, run the whole system with one `docker compose up`, and
  check every flow end to end before writing the final documentation.

## Prompts and outcomes

| Step | Prompt (summary)                | Outcome                                                                                                                                                                                                            |
| ---- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | Merge both branches             | `tests/package.json` conflict resolved by combining both dependency lists; `pnpm-lock.yaml` regenerated with `pnpm install`, never merged by hand                                                                  |
| 2    | Run every check on `main`       | One backend e2e test timed out: the cold Nest boot took 5354 ms with all projects running in parallel. Backend test timeout raised to 20 s; two consecutive full runs passed                                       |
| 3    | Write `docker-compose.yml`      | Postgres 18, Redis 8, mock-services, backend, frontend; health checks and start order (the backend migrates only once the database is healthy); every value has a default                                          |
| 4    | Route the dashboard's API calls | nginx proxies `/api` to the backend (template with `API_UPSTREAM`), so the dashboard is same-origin and needs no CORS                                                                                              |
| 5    | Build the images                | Docker Hub timed out (TLS handshake) twice. Removed `# syntax=docker/dockerfile:1`: it forced a download of the BuildKit frontend for features the built-in one already supports. The retry built all three images |
| 6    | Start the stack                 | Port 5432 was taken on this machine. Postgres and Redis are no longer published by default (safer, and no conflicts for reviewers); `docker-compose.dev.yml` publishes them for local development                  |
| 7    | Smoke test (below)              | Found a real bug in the mock LLM: a polite feature request was escalated                                                                                                                                           |
| 8    | README and AI usage records     | Final README; this record format follows the per-session layout used in an earlier project                                                                                                                         |

## Bug found by the smoke test

The sample "**Tolong** tambahkan fitur dark mode di aplikasi, mata saya cepat lelah" (a feature
request) was classified **High** and got a Notion ticket and a WhatsApp auto-reply. The mock
LLM's keyword rules listed "tolong" (_please_) as a sign of urgency and of negative sentiment.
Indonesian customers use it in almost every polite request, so it carries neither meaning. It
was removed from both lists, with two regression tests: the polite feature request stays Low,
and "Tolong refund, saldo terpotong dua kali" stays Critical. No unit test had caught it,
because none of the test messages combined "tolong" with a harmless request.

## Verification

```
$ pnpm build && pnpm lint && pnpm typecheck && pnpm format:check   # clean
$ pnpm test
 Test Files  23 passed (23)
      Tests  201 passed (201)

$ docker compose up -d
SERVICE         STATE     HEALTH
backend         running   healthy
frontend        running   healthy
mock-services   running   healthy
postgres        running   healthy
redis           running   healthy
```

End to end, through the dashboard's nginx proxy (`http://localhost:8080/api`):

| Check                                           | Result                                                                                                           |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `/api/health` (direct and through nginx)        | `{"status":"ok","database":"up","redis":"up"}`                                                                   |
| Dashboard `/`, a hashed JS asset, `/healthz`    | 200, `application/javascript`, `ok`                                                                              |
| 7 sample messages                               | All `202 accepted`; triaged in seconds; 4 escalated, 3 not                                                       |
| Escalated messages, mocks failing 30% at random | Every sync `success`, some after 2 to 3 attempts; each WhatsApp reply quotes the Notion ticket id                |
| `[mock:invalid]` sample                         | Stored with `source = fallback` (General Inquiry / Medium), not escalated                                        |
| Same `message_id` again                         | `200` duplicate                                                                                                  |
| Invalid payload                                 | `400 VALIDATION_ERROR` with `sender_phone`, `message_text`, `timestamp` details                                  |
| `MOCK_FAILURE_RATE=1`, escalated message        | Both syncs `failed` after 4 attempts: `timed out after 5000 ms` (Notion), `HTTP 429 ... rate_limited` (WhatsApp) |
| `MOCK_FAILURE_RATE=0`, manual retry of both     | `202`, then both `success`                                                                                       |
| Retry again                                     | `409`                                                                                                            |
| Override category                               | `source = manual`, `overriddenAt` set                                                                            |
| Filter `urgency=Low`                            | Only the Low messages                                                                                            |
| After the "tolong" fix                          | The feature request is Low, both syncs `skipped`                                                                 |
| Metrics                                         | Counts match the list (`totalMessages`, `escalatedCount`, per category and urgency)                              |

Not verified: the dashboard was checked through its API, assets and automated UI tests, not by
looking at it in a browser.
