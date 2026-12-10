# Frontend Log (`feat/frontend`)

Short, honest notes for `AI_USAGE.md`. The frontend was built against MSW only; no real backend
was available on this branch.

## Decisions the brief left open

- **Response validation**: `api/client.ts` parses every 2xx body with the contract's Zod schema.
  A backend/frontend drift fails in one place, with a clear message, instead of as `undefined`
  deep in a component. Cost: `zod` ships in the bundle (`zod` is a frontend dependency).
- **One error type**: every failure becomes `ApiRequestError` (`status`, `code`, `message`):
  `ApiError` bodies keep their message, non-JSON errors get a generic one, network failures get
  status 0 / `NETWORK_ERROR`, a body that fails the schema gets `INVALID_RESPONSE`.
- **Retries**: queries retry network/5xx up to 2 times, never 4xx; mutations never retry.
- **Polling**: `refetchInterval: 5000` on list and metrics. TanStack Query's default
  `refetchIntervalInBackground: false` pauses it while the tab is hidden, and
  `refetchOnWindowFocus` refreshes when the tab comes back.
- **Failed poll after success**: keep the last data on screen with an amber "Live updates failed"
  notice instead of replacing the table with an error.
- **Cache after mutations**: write the returned `MessageView` into every cached list page
  (after cancelling in-flight polls so an older response cannot overwrite it), then invalidate
  metrics (and the list, for override, since a category-filtered page may change).
- **URL state without a router**: `lib/locationSearch.ts` is a ~30-line `useSyncExternalStore`
  over `location.search` (`pushState` + `popstate`). Urgency and page are both in the URL;
  changing the urgency resets the page. Invalid values fall back to defaults.
- **Page size**: 10 rows (`INCIDENT_PAGE_SIZE`) so the 12 fixtures show pagination.
- **Message text**: the AI summary is the main cell text; the original message sits in a
  `<details>` ("Original message"), and a failed sync's `lastError` + attempts in another
  `<details>` ("Error details"). Both work with keyboard and touch, unlike `title` tooltips.
- **Override dialog**: native `<dialog>` opened with `showModal()` from a small controlled
  wrapper. No focus trap, `role`, `aria-modal` or Esc handler: the browser provides them and
  returns focus to the trigger. Save is disabled until a different category is selected.
- **Pending triage**: the row shows "Analysing..." across the category and urgency columns, and
  the Edit button is disabled (the backend would answer 409).
- **Triage status `failed`** (in the enum, not described in the brief): shown as "No AI summary
  available" with whatever values exist; override stays allowed (API.md only forbids `pending`).
- **Colours**: urgency Low gray, Medium amber, High orange, Critical red. Categories use violet,
  sky, teal and gray so they never look like urgency. Sync: Synced green, Failed red, Pending
  blue, Skipped gray. Every badge carries its text.
- **Mock realism in the browser**: 300 ms latency per request, and a retried sync turns
  `success` 4 s later, so the retry -> pending -> polled result loop is visible. Both are off in
  tests. The pending-triage fixture stays pending on purpose so "Analysing..." is always visible.
- **Mock store**: handlers sit on an in-memory `MockStore` that implements the API.md rules
  (filters never match pending messages, 409s, metrics computed from the same data).
- **`envDir: '..'`**: Vite reads `VITE_*` from the root `.env`, the file `.env.example`
  documents, instead of a separate `frontend/.env`.
- **MSW out of production**: `main.tsx` checks `import.meta.env.VITE_ENABLE_MSW` inline (not via
  `config`) so Vite drops the mock chunk entirely; verified in `dist/`. The Docker image also
  deletes `mockServiceWorker.js`.
- **React lint rules**: `frontend/eslint.config.js` reuses the root config and adds
  `eslint-plugin-react-hooks` (recommended) and `eslint-plugin-react-refresh` (vite).
- **`getMessage`** is implemented as the brief lists it, but no UI uses it yet.

## Deviations from the brief

- **Test typecheck**: `tests/frontend` has its own `tsconfig.json` (JSX + DOM), and the frontend
  package's `typecheck` script runs it. See the requested change below: without it, root
  `pnpm typecheck` fails in `@triage/tests`.

## Requested changes to frozen files (not made)

1. **`tests/tsconfig.json`** (blocking for `pnpm typecheck`): it includes `**/*.tsx` but has no
   `jsx` option and no DOM lib, so every frontend test fails with TS17004/TS2304. Fix:

   ```diff
   -  "include": ["**/*.ts", "**/*.tsx"]
   +  "include": ["**/*.ts", "**/*.tsx"],
   +  "exclude": ["node_modules", "frontend"]
   ```

   `tests/frontend/tsconfig.json` is then checked by `pnpm --filter @triage/frontend typecheck`
   (part of root `pnpm typecheck`). Verified: with this change applied locally, root
   `pnpm typecheck` passes; the change was reverted before committing.
   (Alternative: add `"jsx": "react-jsx"` and `"lib": ["ES2023", "DOM", "DOM.Iterable"]` there,
   but that gives backend tests DOM globals.)

2. **`.prettierignore`**: add `frontend/public/mockServiceWorker.js`. It is generated by
   `msw init` and should stay byte-identical to the package's copy; today `pnpm format:check`
   flags it.

No contract or environment variable change was needed.

## Bugs and wrong assumptions caught in my own code

- **MSW 3 API**: the v3 README imports handlers from `msw/http` (`http`, `HttpResponse`), and
  `onUnhandledRequest` is now `onUnhandledFrame` on both `worker.start()` and `server.listen()`.
  Checked in `node_modules/msw` before writing the handlers; my v2 memory would have used
  `onUnhandledRequest`.
- **jsdom has no `showModal()`/`close()`** (jsdom 31's `HTMLDialogElement` only reflects
  `open`). Added a small shim in `tests/frontend/support/setup.ts`.
- **`server.use` prepends handlers**: my request recorder was registered before a "hold the
  response" handler, so it never saw the request. Reordered and commented.
- **React `autoFocus` inside a `<dialog>`**: React focuses on mount, before `showModal()` runs
  in the effect, and does not write the `autofocus` attribute, so it had no effect. Removed it and
  rely on the dialog's own initial focus (first radio).
- **`declaration: true` from `tsconfig.base.json`** broke `tsc` on the test helper (TS2883,
  inferred type not portable). Set `declaration: false` in the two `noEmit` configs.
- **Prettier rewrote the generated MSW worker**; restored it with `msw init` (see request 2).
- **`Badge` with an extra `block` class** conflicted with its own `inline-flex`; wrapped the
  marker in a `div` instead.
- **Tailwind v4 renames**: used `shadow-xs` (old `shadow-sm`) and `wrap-break-word` (replaces
  `break-words`).

## For the integration step

- **Build order**: `@triage/contracts` resolves to its `dist/`, so run `pnpm build:contracts`
  before `typecheck`, `test`, `dev` or `build` (the Dockerfile does this).
- **Switching MSW off**: `VITE_ENABLE_MSW=false` (default) and the app calls
  `VITE_API_BASE_URL`. Both are read at build time from the root `.env` (`envDir: '..'`) or
  from the process environment, which wins.
- **Docker**: `docker build -f frontend/Dockerfile --build-arg VITE_API_BASE_URL=... .` from the
  repo root. `frontend/Dockerfile.dockerignore` keeps host `node_modules` out of the context
  (BuildKit picks it up automatically). nginx listens on port 8080 inside the container (unprivileged image); `/healthz` answers 200.
- **CORS**: with an absolute `VITE_API_BASE_URL` (e.g. `http://localhost:3000/api`) the browser
  calls the backend directly, so `CORS_ORIGIN` must include the origin the dashboard is served
  from (e.g. `http://localhost:8080` when compose maps nginx to 8080, plus `5173` for dev).
  Alternative: proxy `/api` in `frontend/nginx.conf` to the backend service and build with
  `VITE_API_BASE_URL=/api`; the client supports relative base URLs.
- **Contract assumptions the backend must meet** (the client validates them): timestamps with
  `Z` (Zod `z.iso.datetime()` rejects offsets), `id` as UUID, `syncs` always `[notion, whatsapp]`,
  `byCategory`/`byUrgency` with every key, and error bodies in the `ApiError` shape.
- **`pnpm-lock.yaml`**: changed on this branch (frontend + test dependencies). Regenerate with
  `pnpm install` after the merge, as the working agreement says.
- `tests/package.json` gained frontend devDependencies (allowed by the working agreement).

## Not verified

- No browser was opened (as instructed): layout, colours, the native dialog's focus return and
  the `VITE_ENABLE_MSW=true pnpm dev:frontend` flow are checked only through jsdom tests and the
  build, not visually. A quick manual look in a browser is worth doing at integration.

## Review follow-up (orchestrator, after the agent finished)

Fixed during review of this branch, with tests:

- **Dead-end page**: a `page` in the URL beyond `totalPages` (old link, or the list shrank) showed
  "No messages" with no pagination. It now says the page does not exist and offers a button to
  the last page.
- **Stale override dialog**: the dialog kept the message snapshot taken when it opened, so a
  category changed by another operator (arriving by polling) was not shown as "(current)". It now
  uses the latest polled version, and keeps the snapshot only when the row left the page.
  Verified that the new test fails without the fix.
- **Retry button labels**: were identical on every row; now they name the customer, like
  "Edit category".
- **nginx**: switched to `nginxinc/nginx-unprivileged` (non-root, port 8080), added a `/healthz`
  endpoint and a Docker `HEALTHCHECK`. The MSW worker is removed in the build stage.
  Not rebuilt yet: Docker Hub timed out (TLS handshake) at the time of the change.
