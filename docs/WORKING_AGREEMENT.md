# Working Agreement (parallel development)

The backend and the frontend are built in parallel on separate branches, from the shared base
commit that contains this file. These rules keep the branches mergeable.

## Ownership

| Area            | Owner branch    | Paths                                                                                                                                  |
| --------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Backend         | `feat/backend`  | `backend/`, `mock-services/`, `tests/backend/`, `docs/agents/BACKEND_LOG.md`                                                           |
| Frontend        | `feat/frontend` | `frontend/`, `tests/frontend/`, `docs/agents/FRONTEND_LOG.md`                                                                          |
| Shared (frozen) | `main`          | everything else: root config, `packages/contracts/`, the rest of `docs/`, `tests/contracts/`, `tests/vitest.config.ts`, `.env.example` |

Each agent's full task description: [`docs/agents/BACKEND_BRIEF.md`](agents/BACKEND_BRIEF.md)
and [`docs/agents/FRONTEND_BRIEF.md`](agents/FRONTEND_BRIEF.md).

- Change only paths you own.
- The only exception: add devDependencies your tests need to `tests/package.json`.
- If the contract (`packages/contracts`, `docs/API.md`) or an environment variable must change,
  do not change it. Stop and report what is needed and why.

## Conventions

- TypeScript strict, ESM (`"type": "module"`), Node 24.
- Import types and schemas from `@triage/contracts`; never redeclare an enum or a DTO.
- Clean architecture in the backend: `domain` (no framework imports) ← `application` (use cases,
  ports) ← `infrastructure` (Prisma, HTTP clients, queues) and `presentation` (controllers).
- Use current, non-deprecated APIs of each library; check its latest documentation.
- Every change comes with tests under `tests/<area>/`, run by `pnpm test`.
- Before calling a branch done: `pnpm lint`, `pnpm typecheck`, `pnpm test` all pass.

## Commits

- Small commits in English. Message format: a short imperative subject line, then a body of
  bullet points (`- ...`). Every line is at most 100 characters.
- No AI attribution lines in commits or PRs (no `Co-Authored-By`, no "Generated with ...").
- `pnpm-lock.yaml` will conflict when branches merge. Do not resolve it by hand: run
  `pnpm install` after the merge to regenerate it.
