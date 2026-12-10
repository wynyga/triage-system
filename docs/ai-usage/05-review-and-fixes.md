# AI session 5: Review of the agents' output and fixes

- **Tool:** Claude Code (VS Code extension), model Claude Opus 5.5
- **Date:** 2026-12-10
- **Goal:** Review each branch before merging: re-run the agents' checks, read the core code,
  rank findings, and fix the approved ones with tests.

## Prompts and outcomes

| Step | Prompt (summary)                   | Outcome                                                                                          |
| ---- | ---------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1    | While waiting, review the frontend | Verdict: mergeable with small fixes; 5 findings, #1 (nginx `/api` proxy) deferred to integration |
| 2    | Fix #2 to #5                       | Dead-end page, stale dialog, duplicate button labels, root nginx; two new tests                  |
| 3    | Review the backend                 | Verdict: mergeable after one fix; 2 findings                                                     |
| 4    | Fix #1 and #2                      | Work stuck `pending` after a failed enqueue; prompt tag spoofing; ten new tests                  |

## Frontend findings

| #   | Finding                                                                                                                         | Fix                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 2   | `?page=9` (or a list that shrank) showed "No messages" with no pagination: a dead end with a misleading message                 | "Page 9 does not exist" with a button to the last page                                                |
| 3   | The override dialog kept a snapshot from when it opened, so a category changed by another operator was not shown as "(current)" | Uses the latest polled message; keeps the snapshot only if the row left the page                      |
| 4   | Every row's retry button had the same accessible name                                                                           | The label names the customer, like "Edit category"                                                    |
| 5   | nginx ran as root, no health check                                                                                              | `nginx-unprivileged` on 8080, `/healthz`, Docker `HEALTHCHECK`; MSW worker removed in the build stage |

The new test for #3 was run once with the fix disabled to prove it catches the bug: 1 failed,
3 passed; with the fix, all passed.

## Backend findings

| #   | Finding                                                                                                                                                        | Fix                                                                           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1a  | Webhook stored the message, enqueue failed (Redis down), sender got 500; the sender's retry got `200 duplicate` and the message stayed pending until a restart | A duplicate whose triage is still pending is queued again (idempotent job id) |
| 1b  | A manual retry moved the sync `failed → pending`, then enqueue failed: stuck `pending`, and the dashboard's Retry answered 409. No way out for the operator    | Back to `failed` with `lastError = "Retry could not be queued: ..."`          |
| 1c  | Startup recovery covered triage only                                                                                                                           | `RecoverPendingWork` also re-queues pending syncs of High/Critical messages   |
| 2   | Only the exact lowercase `</customer_message>` was neutralised in the prompt                                                                                   | Any opening or closing tag of that name, in any case and spacing              |

This is the same failure pattern the Laravel review criticises (data saved, follow-up effect
lost), so it was worth fixing before a reviewer found it.

Two existing e2e tests failed after the fix. Neither was a bug: startup recovery now queues the
fixture's pending WhatsApp sync at boot, and a pending duplicate now re-queues triage. The
expectations were updated and the recovery got its own e2e assertion.

## Verification

```
feat/frontend $ pnpm test
 Test Files  10 passed (10)
      Tests  59 passed (59)

feat/backend  $ pnpm lint && pnpm typecheck && pnpm --filter @triage/backend build   # clean
feat/backend  $ pnpm test
 Test Files  15 passed (15)
      Tests  162 passed (162)
```

The new Prisma query (`findPendingSyncsOfEscalatedMessages`) was run against a real Postgres 18
container with the committed migration, not only the in-memory repository:

```
All migrations have been successfully applied.
escalated syncs: OK      # only the Critical message's WhatsApp sync; not Low, not success
pending triage: OK
```

Not verified in this session: the rebuilt frontend image, because Docker Hub timed out (TLS
handshake). It was built in [session 6](06-integration-and-docker.md).
