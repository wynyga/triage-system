# AI session 2: Monorepo foundation and shared contracts

- **Tool:** Claude Code (VS Code extension), model Claude Opus 5.5
- **Date:** 2026-12-10
- **Goal:** Phase 0. Build everything both agents depend on, then freeze it: workspace config,
  the API contract, environment variables and written briefs.

## Prompts and outcomes

| Step | Prompt (summary)                              | Outcome                                                                                                                                                                                                                  |
| ---- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | Start Phase 0 (including `git init`)          | pnpm workspace, strict `tsconfig.base.json`, ESLint 10 flat config, Prettier, `.editorconfig`                                                                                                                            |
| 2    | Write the contract                            | `packages/contracts`: enums, webhook payload (`z.e164()`, `z.iso.datetime()`), triage output, message view, list query, override, metrics, health, error shape                                                           |
| 3    | Document the API                              | `docs/API.md`: routes, status codes, idempotency, processing flow, mock service API and failure injection                                                                                                                |
| 4    | Agree on configuration                        | `.env.example` with every variable, before any service reads one                                                                                                                                                         |
| 5    | Did you write a context file for both agents? | No, at that point the context lived only in the planned prompts. Added `docs/agents/BACKEND_BRIEF.md` and `FRONTEND_BRIEF.md` (scope, fixed decisions, architecture, tests, definition of done) and a log file per agent |
| 6    | Set the rules for parallel work               | `docs/WORKING_AGREEMENT.md`: who owns which paths, frozen files, commit format, how to handle the lockfile conflict                                                                                                      |

## Design decisions

- **The contract is frozen.** Agents may not edit `packages/contracts`, `docs/API.md` or
  `.env.example`; they record a request instead. Both agents finished without needing one.
- **Snake_case only where the sender defines it.** The webhook payload keeps the brief's field
  names; every other body is camelCase.
- **Unknown webhook fields are stripped, not rejected**, so the channel can add fields without
  breaking ingestion.
- **Every agent keeps a log** of decisions, deviations and bugs it caught in its own code. The
  logs are the raw material for this AI usage record.

## Verification

```
$ pnpm build:contracts && pnpm lint && pnpm typecheck && pnpm format:check   # clean
$ pnpm test
 Test Files  2 passed (2)
      Tests  22 passed (22)
```
