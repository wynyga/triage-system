# Frontend Brief (agent: `feat/frontend`)

You are building the frontend half of a take-home technical assignment for a Full-Stack Developer
role. A reviewer will read every line, and the candidate must explain the code in a live
walkthrough. Clarity, correctness and a calm, usable interface matter more than visual effects.

Read first, in this order:

1. [`docs/WORKING_AGREEMENT.md`](../WORKING_AGREEMENT.md): ownership, conventions, commit format
2. [`docs/API.md`](../API.md): routes, status codes and behaviour of the backend
3. [`packages/contracts/src`](../../packages/contracts/src): every type you must use
4. [`.env.example`](../../.env.example): `VITE_API_BASE_URL`, `VITE_ENABLE_MSW`

The backend is being built at the same time on another branch. Do not wait for it: develop
against Mock Service Worker handlers that follow the contracts exactly.

## What the assignment asks (Part B)

A simple operational monitoring dashboard in React (ES6+):

1. **Metrics overview**: total messages, category distribution, count of High/Critical.
2. **Incident feed table**: AI-analysed messages with badges for category and urgency, sync
   status for Notion and WhatsApp, and a filter by urgency.
3. **Manual override & re-trigger**: operators change the category manually, and retry a sync
   that failed.

## Fixed decisions (do not change)

| Topic       | Decision                                                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Build       | Vite (latest), React 19, TypeScript strict, ESM                                                                                                                                |
| Data        | TanStack Query v5; one `api/` module with typed fetch functions; no global state library                                                                                       |
| Styling     | Tailwind CSS v4 through `@tailwindcss/vite`                                                                                                                                    |
| Mock API    | MSW, enabled when `VITE_ENABLE_MSW=true`; handlers and fixtures typed with contract types                                                                                      |
| Routing     | None needed: a single page                                                                                                                                                     |
| Charts      | No chart library: category distribution as accessible CSS bars with numbers                                                                                                    |
| Tests       | Vitest + Testing Library + `@testing-library/user-event` + MSW (`msw/node`), in `tests/frontend/` with its own `vitest.config.ts` (`name: 'frontend'`, `environment: 'jsdom'`) |
| UI language | English labels (enum values are English already)                                                                                                                               |

## Structure

```
frontend/src/
├── main.tsx                 starts MSW first when enabled, then renders
├── App.tsx                  page layout
├── config.ts                reads VITE_* env once, typed
├── api/
│   ├── client.ts            fetch wrapper: base URL, JSON, ApiError -> typed error class
│   ├── messages.ts          listMessages, getMessage, overrideCategory, retrySync
│   ├── metrics.ts           getMetricsOverview
│   └── queries.ts           query keys + hooks (useMessages, useMetrics, mutations)
├── features/
│   ├── metrics/             MetricsCards, CategoryDistribution
│   └── incidents/           IncidentTable, UrgencyFilter, CategoryBadge, UrgencyBadge,
│                            SyncStatusBadge, OverrideCategoryDialog, RetrySyncButton, Pagination
├── components/ui/           Button, Badge, Dialog wrapper, Spinner, EmptyState, ErrorState
└── mocks/                   browser.ts, handlers.ts, fixtures.ts (also imported by tests)
```

## Behaviour

- **Live updates**: poll list and metrics (`refetchInterval` around 5 s) so triage results and
  sync status changes appear without reload. Pause polling when the tab is hidden (TanStack Query
  default behaviour is fine; state it).
- **Filter**: urgency filter (All, Low, Medium, High, Critical) drives the `urgency` query
  parameter. Keep it in the URL search params so a filtered view can be shared and survives
  reload. Category filter is a nice extra, not required.
- **Pending triage**: rows whose `triage.status` is `pending` show "Analysing..." instead of
  badges and cannot be overridden.
- **Fallback**: when `triage.source` is `fallback`, show a small marker ("AI fallback") so
  operators know the values are defaults and should be checked. `manual` shows "Edited".
- **Sync status**: one badge per target. `failed` shows the `lastError` (tooltip or expandable
  detail) and a Retry button. Retry calls the endpoint, then the row shows `pending` until polling
  brings the result. Disable the button while the request is in flight.
- **Override**: a dialog (native `<dialog>` or an accessible equivalent) with the four categories.
  On success, update the cache (or invalidate list + metrics) and close. On error, keep the
  dialog open and show the message.
- **States**: every data view has loading, empty and error states. Errors show the `message`
  from `ApiError` and a retry action.
- **Accessibility**: semantic table, labelled controls, keyboard usable dialog, focus returns to
  the trigger, colour is never the only signal (badges carry text).
- **Urgency colours**: Low neutral, Medium amber, High orange, Critical red. Category badges use
  distinct but quiet colours.
- **Message text**: long text is truncated in the table with the full text available (expand
  row or title attribute). Show the AI summary prominently; it is what operators act on.

## MSW fixtures

Realistic Indonesian customer messages covering every category, every urgency, every sync
status (`pending`, `success`, `failed` with an error like `HTTP 429 after 4 attempts`,
`skipped`), one `pending` triage, one `fallback`, one `manual`. Handlers implement filtering,
pagination, override (409 while pending) and retry (409 unless failed) the way `docs/API.md`
says, so the UI is exercised against realistic behaviour.

## Docker

Write `frontend/Dockerfile`: multi-stage, build with `node:24-alpine` + pnpm via corepack
(build context = repo root, because `@triage/contracts` is a workspace package), serve the static
build with `nginx:alpine` and a small `frontend/nginx.conf` (SPA fallback, gzip, cache headers for
hashed assets). `VITE_API_BASE_URL` is a build argument. Do NOT write `docker-compose.yml`.

## Tests (minimum)

- Incident table renders rows from the API with badges and sync status
- Urgency filter changes the request and the URL
- Override dialog: select a category, submit, sees the updated badge; 409 shows the error
- Retry button: calls the endpoint for a failed sync, disabled while pending
- Metrics cards show totals and the escalated count; loading and error states render

## Definition of done

- `pnpm lint`, `pnpm typecheck`, `pnpm test` pass from the repo root.
- `pnpm --filter @triage/frontend build` passes.
- Package name `@triage/frontend` with `dev`, `build`, `preview`, `typecheck` scripts.
- `VITE_ENABLE_MSW=true pnpm dev:frontend` shows a working dashboard with no backend running.

## Log (`docs/agents/FRONTEND_LOG.md`)

Keep it short and honest. It feeds `AI_USAGE.md`:

- Decisions you made that this brief left open, with one line of reasoning each
- Deviations from this brief and why
- Contract changes you need (you must not make them yourself)
- Bugs or wrong assumptions you caught in your own generated code (library API changes,
  deprecated APIs, Tailwind v4 / MSW / React 19 differences, etc.) and how you fixed them
- Anything the integration step (docker-compose, switching MSW off) must know

## Environment note

On this Windows machine, run pnpm through PowerShell. In Git Bash, nested `pnpm` calls inside
package scripts fail because `pnpm` is not on the cmd PATH.
