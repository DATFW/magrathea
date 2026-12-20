---
name: dev-implementation
description: >-
  Implement a scoped feature, bug fix or accepted experiment in a web or mobile project. Use for implementação, desarrollo and regression fixes after scope is established. Exclude planning-only requests and code reviews.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# Implement a change

Use the repository instructions (AGENTS.md, CLAUDE.md, README) and the issue's acceptance criteria. When invoked independently, resolve the project and its conventions first. For a new app confirm the goal, repository, intended environment and branch flow. Surface missing prerequisites without creating external records outside the request.

## Primary backend path

For growing Node APIs, standalone backends and explicit adoption work, use scalable-node-rest, unless the project's AGENTS.md or CLAUDE.md defines another backend profile. Read its architecture, HTTP/auth, delivery and operations references first. Specify the vertical slice, DTOs, errors, persistence and acceptance tests before Red. For this profile prefer a service and introduce a dedicated use case only for a complex workflow. Preserve the approved contract and existing identity system. Keep OpenAPI 3.1, Zod, DTOs, tests and docs aligned. Use Pino correlation and redaction. Include queue behavior only where required. Complete Green and refactor under passing tests.

## SOLID, folders and readable control flow

Use the project's existing structure. For a growing Node API group a domain under `src/modules/<domain>/` with routes, schemas, controllers, services, repositories and response DTOs as needed. Keep shared error translation in `src/errors/` and transport middleware in `src/middlewares/`. For a client, keep screens, state, API services and mappings near the feature they serve. Document the folder's purpose and dependencies. Create a folder when it owns real behavior.

| Principle | Implementation check |
| --- | --- |
| Single responsibility (SRP) | Move SQL out of controllers and business decisions out of views. Split by reason to change. |
| Open/closed (OCP) | When a second delivery provider arrives, extend the adapter boundary while keeping unrelated policies stable. Avoid speculative strategies. |
| Liskov substitution (LSP) | Implementations of the same contract must preserve accepted inputs, results, errors and side effects. Run the same examples against each. |
| Interface segregation (ISP) | Give a read-only consumer the lookup it needs. Avoid requiring it to implement writes or unrelated operations. |
| Dependency inversion (DIP) | Keep business rules independent of HTTP and vendor SDKs. Supply a function or narrow port at composition time where a dependency varies. |

Prefer descriptive names, guard clauses and explicit intermediate results. A few extra lines are worthwhile when they expose a decision or a failure path. Keep a simple map or comprehension for one obvious transformation. Expand nested comprehensions, chained filters and reductions, nested ternaries or callbacks when they combine policy, mutation, I/O or error handling. Avoid generic base classes, pass-through wrappers and helpers that only rename a single expression.

For example, when a missing amount must be skipped but zero counts as a valid payment, keep both decisions visible.

```ts
let paidTotalCents = 0
let paidCount = 0
for (const invoice of invoices) {
  if (invoice.status !== "paid") continue
  if (invoice.amountCents == null) continue
  paidTotalCents += invoice.amountCents
  paidCount += 1
}
```

## Error handling

Trace invalid input, expected business failures and unexpected dependency errors to the caller. Catch only to recover, compensate, clean up or translate a known condition. Preserve the original cause internally. Never turn a failed read into an empty success. Use a single transport error handler for a scalable API, honoring the approved status, machine code and safe response shape. Log unexpected failures once with redacted context and a correlation ID. On clients distinguish an empty state from failure and retry only when safe. Test the public response and side effects for each changed failure path.

## Deliver one testable behavior

1. Inspect the base revision, local changes and nearby implementations. State the observable outcome, the smallest slice to change and what stays untouched. Preserve unrelated work.
2. Reuse the contract assessment for any affected interface. If missing, apply dev-api-contract before changing consumers. Isolate blocked behavior and proceed with the parts supported by evidence.
3. For a fix reproduce the reported failure. For a feature encode the acceptance example. Run the focused test first and check that it fails for the expected reason. If execution is unavailable, state the limitation and provide a verification path.
4. Implement the smallest coherent change. For REST clients, keep endpoint knowledge in client services. For backend changes use the active profile's domain layer and approved schema. For prototypes use typed fixtures or the agreed prototype store behind validated procedures. Keep simulation outside screens. Never promote a prototype as a side effect.
5. For web changes handle loading, empty, error and success states and preserve keyboard use. For mobile changes consider permissions, interrupted connectivity and resuming a request where relevant. Use the product's language and existing design system.
6. Rerun the focused test, review the final diff and use dev-documentation for affected pages. Record durable decisions through dev-knowledge when relevant. Apply dev-qa to the resulting revision and include its actual verdict.

Report the completed behavior, changed files, validation evidence, unresolved gaps and next action. Keep ticket updates, pushes, PRs and releases within the user's authorized scope. Do not restart the workflow selector when a plan is already active.

## Team edition

Claim the task on the board before writing, with the paths you own. Work on your own branch, ideally in your own worktree. Edit only owned paths; if the change needs a file someone else owns, stop and ask the owner or orchestrator. When a shared contract is involved, build on the merged contract, never on another agent's unmerged branch. Hand off through dev-handover and request review from someone who did not write the change.
