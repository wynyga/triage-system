# Smart Customer Feedback & Incident Triage System

Receives customer messages from a messaging webhook (simulated WhatsApp), classifies them with an
LLM, and escalates urgent ones to an incident workspace (simulated Notion) with an automatic
WhatsApp reply. Operators monitor and correct the results from a React dashboard.

> **Status:** work in progress. Sections marked _TBD_ are completed once the backend and
> frontend are integrated.

## Repository layout

```
.
├── backend/            NestJS API + BullMQ workers (webhook, AI triage, integrations)
├── frontend/           React dashboard (Vite)
├── mock-services/      Mock Notion & WhatsApp APIs with failure injection
├── packages/contracts/ Shared Zod schemas, enums and DTO types (single source of truth)
├── tests/              Vitest projects: contracts, backend, frontend
├── docs/API.md         Routes, status codes and processing flow
├── docker-compose.yml  Postgres, Redis, backend, frontend, mock-services   (TBD)
├── REVIEW_NOTES.md     Part C: Laravel code review & regression analysis    (TBD)
└── AI_USAGE.md         Part D: how AI coding assistants were used           (TBD)
```

## Tech stack

| Layer     | Choice                                                                            |
| --------- | --------------------------------------------------------------------------------- |
| Runtime   | Node.js 24 LTS, TypeScript 6, pnpm workspaces                                     |
| Backend   | NestJS 12, Prisma 7, PostgreSQL, BullMQ + Redis                                   |
| AI        | OpenAI-compatible (OpenAI, OpenRouter) or Gemini; structured mock when no API key |
| Frontend  | React 19, Vite, TanStack Query, Tailwind CSS                                      |
| Contracts | Zod 4, shared by backend validation and frontend types                            |
| Tests     | Vitest (backend with SWC for decorator metadata), Supertest, Testing Library      |

## Architecture

_TBD_. Processing flow and API: see [docs/API.md](docs/API.md).

## Getting started

### Prerequisites

- Node.js 24+ and pnpm 9+ (`corepack enable`)
- Docker with Docker Compose v2

### Run everything with Docker

_TBD_

### Run locally for development

```bash
pnpm install
pnpm build:contracts
cp .env.example .env
```

_TBD: database, backend, frontend and mock-services commands._

## Testing

```bash
pnpm build:contracts
pnpm test                 # every project
pnpm test:backend         # one project (also: test:frontend)
pnpm --filter @triage/tests test:coverage
```

## Quality checks

```bash
pnpm lint
pnpm typecheck
pnpm format:check
```
