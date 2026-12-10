# AI session 4: Laravel code review (Part C)

- **Tool:** Claude Code (VS Code extension), model Claude Opus 5.5
- **Date:** 2026-12-10
- **Goal:** Write `REVIEW_NOTES.md` while the agents were building, and make sure every claim in
  it is correct.

## Prompts and outcomes

| Step | Prompt (summary)                                          | Outcome                                                                                                                                                                                                                                     |
| ---- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Review the PR's `updateStatus` change for production risk | Findings ranked by severity, verdict _request changes_; three blockers: synchronous call without timeout, 500 after `save()`, two senders of WhatsApp messages                                                                              |
| 2    | Answer the three questions                                | Worker exhaustion and cascading failure; saved-but-500 leading to client retries and duplicate side effects; conflicting customer messages; payload not matching the AI Triage webhook; message floods hurting the WhatsApp quality rating  |
| 3    | Pre-release checklist                                     | Blockers, logic fixes, tests, release and operations (queued job with `afterCommit`, one owner of customer notifications, `FormRequest` + Policy, idempotency key, row lock, feature flag, shadow mode, circuit breaker) plus a code sketch |
| 4    | Self-review of the draft                                  | Corrections below                                                                                                                                                                                                                           |
| 5    | Check the closing section against the real backend        | Confirmed after the backend review: `202` without waiting, `message_id` idempotency, backoff with jitter and `Retry-After`, one sync row per target                                                                                         |

## Corrections made to AI output

- **Wrong claim about defaults.** The draft said Laravel's HTTP client has no strict timeout. It
  has a 30 s default; Guzzle and cURL used directly have none. Rewritten to say exactly that,
  and that `AiTriageClient`'s implementation is not visible in the PR.
- **Invalid code in the sketch.** `$order->lockForUpdate()` was called on a model instance; it is
  a query builder method. Replaced with `Order::whereKey(...)->lockForUpdate()->firstOrFail()`
  inside the transaction.
- **Lost old status.** The sketch read `getOriginal('status')` after `save()`, when the original
  is already synced to the new value. The old status is now captured inside the transaction.

## Verification

Reviewed by reading against the PR code and the Laravel behaviour cited; the claims about this
repository's backend were checked against the merged code (see
[session 5](05-review-and-fixes.md)).
