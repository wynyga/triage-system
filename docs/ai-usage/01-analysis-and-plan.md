# AI session 1: Brief analysis and monorepo plan

- **Tool:** Claude Code (VS Code extension), model Claude Opus 5.5
- **Date:** 2026-12-10
- **Goal:** Understand what the brief really tests, choose the stack, and plan a monorepo that two
  AI agents can build in parallel without blocking each other.

## Prompts and outcomes

| Step | Prompt (summary)                                                  | Outcome                                                                                                                                                                                                                                                          |
| ---- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | What do you think of this brief and the job posting?              | The posting page could not be fetched (HTTP 403), so the analysis used the brief only: a Laravel main app plus new AI/automation services; the brief rewards engineering judgment (code review, regression check, honest AI usage) more than feature count       |
| 2    | List the traps a reviewer will look for                           | Part C: synchronous call inside the request, 500 after `save()`, duplicate WhatsApp messages, no validation, typo in the message. Part A: idempotency on `message_id`, asynchronous processing, retry with `Retry-After`, untrusted LLM output, prompt injection |
| 3    | Plan the repository as a monorepo                                 | pnpm workspaces; `backend/`, `frontend/`, `tests/` at the root because the brief's checklist names them; a shared `packages/contracts`                                                                                                                           |
| 4    | Choose backend language and LLM strategy (asked as a question)    | **NestJS (TypeScript)**, so types are shared with React; **real LLM adapters plus an automatic mock** when no API key is set                                                                                                                                     |
| 5    | Must the work be sequential, or can FE and BE be split per agent? | Split is possible if the contract is fixed first: Phase 0 sequential (contracts), Phase 1 parallel in separate git worktrees, Phase 2 sequential integration                                                                                                     |

## Plan output

| Topic         | Decision                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------ |
| Monorepo      | pnpm workspaces, no Nx/Turbo                                                               |
| Backend       | NestJS + Prisma + PostgreSQL                                                               |
| Async work    | BullMQ + Redis: the webhook answers `202` at once; triage and syncs run in workers         |
| Contract      | Zod schemas in `packages/contracts`, used by backend validation and frontend types         |
| LLM           | Port with adapters: OpenAI-compatible (OpenAI, OpenRouter), Gemini, mock                   |
| Third parties | Separate mock service with failure injection (timeout, 429, 500), so retries are real HTTP |
| Frontend      | Vite + React + TanStack Query + Tailwind                                                   |
| Data model    | `messages`, `triage_results`, `integration_syncs` with a unique `(message, target)`        |

## Version check

Package versions were read from the npm registry before writing any code, because the model's
memory of library APIs can be out of date:

| Finding                                                                          | Consequence                                                                           |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| NestJS 12 is ESM-only                                                            | Test runner changed from Jest to **Vitest** (backend with SWC for decorator metadata) |
| TypeScript 7.0 is out, but typescript-eslint and ts-jest support `< 6.1` / `< 7` | **TypeScript 6.0**                                                                    |
| Prisma `latest` points at an 8.0 release candidate                               | **Prisma 7.10** (stable)                                                              |

## Verification

No code in this session. The plan was reviewed and approved before Phase 0 started.
