# Architecture

One deployable process. It serves the API and the compiled client, because
there is no deployment, scaling or ownership reason to split them.

```
request
  │
  ├─ pino-http            request correlation
  ├─ express.json         body parsing; malformed JSON → 400
  │
  ├─ /api/v1 health       public
  ├─ /api/v1 events       resolveActor → controller → service → repository
  │                                                        │
  │                                                   Drizzle / pg
  │                                                        │
  │                                                   plan_events
  ├─ express.static       the compiled client
  ├─ notFoundHandler      → AppError NOT_FOUND
  └─ errorHandler         the only place that writes an error body
```

The order is fixed by the standard and it matters: the static handler has to sit
before the 404, or it is unreachable. That mistake happened once in this project
and a test caught it.

## Boundaries

| Layer | May know about | May not |
| --- | --- | --- |
| Routes | method, path, middleware | SQL, policy |
| Controller | Zod schemas, DTOs, status codes | SQL, business decisions |
| Service | policy, ownership, transactions | Express, serialization |
| Repository | Drizzle, predicates, projections | HTTP, DTOs |
| DTO | the public shape | I/O, permissions |

`shared/finance/` is the financial engine, used by both the client and the API. It
has no dependency on either: no React, no Express, no database. That is what
lets the same 99 tests verify the maths that the browser and the server both
run.

## Transaction and effect edges

There are none yet. Appending an event is a single-row insert, and the standard
is explicit that a transaction should not be added without a multi-row
invariant to protect.

The first real edge arrives with projections: reading a range of events and
writing a derived snapshot has to be one transaction, or a concurrent append
can produce a snapshot that matches no actual state of the log.

## Why events, and not a table of months

The client kept the current override map in `localStorage`. Every correction
destroyed the previous one, so the plan could show the present but never answer
"what did we think in October, and what did it cost us to be wrong?".

Storing facts instead of totals makes three things possible that a table of
months cannot give:

- **Replay.** The current plan is a fold over the log. A bug in the fold is
  fixed by changing the fold, not by migrating data that was computed wrongly.
- **Scenarios.** A branch is the same log with extra hypothetical events. No
  copy of the plan, and no risk of a scenario leaking into reality.
- **Variance.** Projected against observed, per month, because both are in the
  log with the dates on which each was believed.

The cost is real and worth naming: every read becomes a fold, and a fold over a
growing log needs snapshots eventually. That is why `seq` exists and is indexed
with `user_id` from the first migration — a snapshot is "the fold up to seq N",
and without a total order there is nothing to anchor it to.
