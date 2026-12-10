# AI session 3: Parallel build by two agents

- **Tool:** Claude Code sub-agents (general-purpose), one per `git worktree`
- **Date:** 2026-12-10
- **Goal:** Phase 1. Build the backend and the frontend at the same time on separate branches,
  each against the frozen contract.

## Setup

```
D:/Can/Project/triage-system           [main]
D:/Can/Project/triage-system-backend   [feat/backend]
D:/Can/Project/triage-system-frontend  [feat/frontend]
```

Each agent got a short prompt pointing at its brief. The key rules from that prompt:

> "Change only the paths you own; the contract is frozen. Use current, non-deprecated library
> APIs: check the installed package's types in node_modules before relying on memory. Tests
> must not need Docker. Final report: decisions, deviations, requested contract changes, bugs
> you caught in your own code, anything not verified, stated plainly."

The frontend agent was also told to use the `modern-web-guidance` skill before writing UI code,
and not to open a browser.

## Outcomes

| Agent                | Built                                                                                                                                                                                       | Tests                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Backend (7 commits)  | NestJS 12 API and BullMQ workers in clean-architecture layers; Prisma 7 schema and migration; LLM adapters, safe parser and prompt; retry policy; optional HMAC; mock-services; Dockerfiles | 130 backend tests (unit + e2e without Docker) |
| Frontend (7 commits) | Dashboard: metrics, incident table with badges and sync status, urgency filter in the URL, override dialog, retry button, polling; MSW handlers and fixtures; Dockerfile and nginx          | 35 frontend tests                             |

Decisions the agents made that the briefs left open (selection):

- Retries live inside the sync job; BullMQ gets one attempt for syncs, so there is a single
  retry layer.
- The WhatsApp job starts 2 s after the Notion job, so the reply usually quotes the ticket
  number, but it never waits for Notion to succeed.
- The dashboard validates every response with the contract schemas; one error class for all
  failures; queries retry network and 5xx errors, never 4xx.

## Bugs the agents caught in their own code

Found by reading the installed packages or by running the code, before reporting:

| Area         | Bug                                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| BullMQ 6     | A job id `triage:<id>` throws ("Custom Id cannot contain :")                                                     |
| Prisma 7     | `env()` from `prisma/config` throws when the variable is missing, which would break `prisma generate` in Docker  |
| BullMQ       | Per-queue `defaultJobOptions` replace the root options instead of merging                                        |
| NestJS tests | `Module({...})(class X {})` returns `undefined` with legacy decorators                                           |
| Live run     | The WhatsApp reply never had a ticket number: both jobs ran in the same millisecond                              |
| Design       | The first `TriageMessage` could lose the sync enqueue after a crash; escalation is now derived from stored state |
| MSW 3        | `onUnhandledRequest` was renamed `onUnhandledFrame`; handlers import from `msw/http`                             |
| React 19     | `autoFocus` has no effect inside a `<dialog>` opened with `showModal()`                                          |
| jsdom        | No `showModal()`; a small shim in the test setup                                                                 |
| Tailwind 4   | Renamed classes (`shadow-xs`, `wrap-break-word`)                                                                 |

Full lists: [BACKEND_LOG.md](../agents/BACKEND_LOG.md) and [FRONTEND_LOG.md](../agents/FRONTEND_LOG.md).

## Requests for frozen files

Both agents asked for small changes they were not allowed to make; the orchestrator applied
them on `main`:

- `tests/tsconfig.json`: exclude `frontend` (it has its own JSX config); enable decorators for
  the backend e2e tests.
- `.prettierignore`: the generated MSW worker and the generated Prisma client.

## Verification

Claims re-run by the orchestrator in each worktree, not taken from the reports:

```
feat/frontend $ pnpm lint && pnpm --filter @triage/frontend typecheck   # clean
feat/frontend $ pnpm test
 Test Files  10 passed (10)
      Tests  57 passed (57)
feat/frontend $ pnpm --filter @triage/frontend build                    # built

feat/backend  $ pnpm lint && pnpm typecheck && pnpm build               # clean
feat/backend  $ pnpm test
 Test Files  14 passed (14)
      Tests  152 passed (152)
```
