# Spec — plan state (the fold)

## Purpose

The plan lives in two places that do not know each other. The client keeps
`assumptions` and `overrides` in `localStorage`; the API keeps immutable events.
Nothing turns one into the other, so the event log is a write-only archive and
the real plan is still a browser-local map that the next edit overwrites.

This slice builds the fold: `PlanEvent[] → PlanState`. It is the piece every
remaining step depends on — the projections endpoint, the scenario comparison
against actuals, and the migration of the user's existing `localStorage` data
into the log.

It also closes a gap the migration exposed, stated plainly because it changes
the events contract.

## What the current event vocabulary cannot say

The client can express five things that no event type can carry:

| Client state | Event type today |
| --- | --- |
| `overrides[m].income` — the real salary received | none |
| `overrides[m].fixedCosts` — the real fixed costs | none |
| `overrides[m].skipBitcoin` | none |
| removing a manual entry | none |
| clearing a month's adjustments | none |
| putting the assumptions back to default | none |

Migrating with the vocabulary as it stands would drop all five without
anything saying so. The five new types below are therefore part of this slice,
not a later one: an incomplete vocabulary is not a smaller migration, it is a
lossy one.

Nothing has ever been written to `plan_events` — the integration gate has never
run — so this is the last moment at which the vocabulary can change for free.

## Event types after this slice

| Type | Payload | Fold effect |
| --- | --- | --- |
| `balance.observed` | `{ month, balance }` | sets the month's real balance |
| `salary.observed` | `{ month, income }` | **replaces** the projected salary |
| `costs.observed` | `{ month, fixedCosts }` | **replaces** rent + variable costs |
| `bitcoin.skipped` | `{ month, skipped }` | no DCA contribution that month |
| `expense.recorded` | `{ month, label, amount }` | **adds** an outflow entry |
| `income.recorded` | `{ month, label, amount }` | **adds** an inflow entry |
| `entry.removed` | `{ entryId }` | removes the entry that event created |
| `override.cleared` | `{ month }` | drops every adjustment of that month |
| `assumption.changed` | `{ key, value }` | sets one assumption |
| `assumptions.reset` | `{}` | back to `DEFAULT_ASSUMPTIONS` |
| `strategy.toggled` | `{ strategyId, enabled }` | turns a strategy on or off |

**`salary.observed` and `income.recorded` are one letter apart in meaning and
opposite in effect.** The first says "the salary that month was actually
€2.100" and replaces a projected number. The second says "€300 came in on top"
and adds a line. Mixing them double-counts or erases income, and the result
looks plausible either way, which is what makes it worth this paragraph. The
fold test asserts both in the same case so the difference cannot drift.

`expense.recorded` keeps an unsigned amount: the sign belongs to the type, so a
typo cannot turn an expense into income. The fold is where the sign is applied.

## The fold

`shared/finance/fold.ts`, pure. No database, no Express, no React.

```ts
foldPlanEvents(events: FoldableEvent[]): FoldResult
```

`FoldableEvent` is `{ id, seq, type, payload }`. The fold starts from
`DEFAULT_ASSUMPTIONS` and an empty override map, applies the events **in `seq`
order**, and prunes empty overrides at the end.

### Why `seq` and not `occurredAt`

A correction is a new event, never an `UPDATE`. So two `balance.observed` for
the same month both exist, and the fold has to pick one. It picks the one
recorded last, which is `seq` — not the one that *happened* last.

This is not a detail. Facts arrive late: the real October balance can be
entered after a November expense. If the fold ordered by `occurredAt`, a
correction entered today about August would lose to a value entered in August,
and the newest knowledge would be the one discarded. `seq` exists for exactly
this, and the fold is its first real consumer.

The migration makes the point concrete: every event it generates carries the
same `occurredAt`, because `localStorage` has no timestamps. Ordering by
`occurredAt` would make the migrated plan arbitrary. Ordering by `seq` makes it
exact.

### Entry identity

A manual entry's id **is** the id of the event that created it. That is what
makes `entry.removed { entryId }` expressible at all: there is no other stable
handle, and a label is not one — two "Livros" in the same month are two
entries.

Consequence, stated because it surprises: ids do not survive the migration. The
client's current ids are `${month}-${timestamp}` strings it invented; after the
migration an entry's id is a uuid. Nothing references those ids outside the
browser, so nothing breaks — but the round-trip property below is "identical up
to entry ids", not "identical".

### Unknown assumptions are ignored, not applied

`assumption.changed` carries `{ key, value }` with `key` as free text. The fold
applies it only when the key exists in `DEFAULT_ASSUMPTIONS` **and** the value's
type matches the default's type. Anything else is collected into
`FoldResult.ignored` and reported.

Both halves matter. A key that was removed from the model later would otherwise
inject a property the engine never reads — harmless-looking and permanent. A
value of the wrong type is worse: `"2100"` as a string flows into the engine and
`"2100" - 450` is `1650`, while `"2100" + 450` is `"2100450"`. The log is
immutable, so an event that cannot be applied today will still be there in a
year; ignoring it loudly is the only honest option.

### Pruning

An override that ends up with no fields is removed from the map. `pruneOverride`
moves to `shared/finance/overrides.ts` and is used by both the fold and the
client, because two definitions of "empty" would diverge at the first new field.

## The endpoint

`GET /api/v1/plan/state`, protected.

```json
{
  "state": { "assumptions": {...}, "overrides": {...}, "strategies": {...} },
  "events": { "count": 12, "lastSeq": 12 },
  "ignored": [{ "seq": 7, "type": "assumption.changed", "reason": "unknown key: oldRent" }]
}
```

Writes do not come here. The client appends to `POST /api/v1/events` and reads
the folded state back. One writer, one reader, and no endpoint that can write
state without leaving a fact behind.

### Reading the whole log

The fold needs every event, so this is the one read path without a page. That
is a bounded risk today and a real one later: at this plan's rate — a handful
of events a month — the log is in the hundreds for years.

Two things keep it honest instead of hopeful. The response reports
`events.count`, so the moment the log stops being small is visible rather than
guessed. And `FOLD_EVENT_CAP` (50 000) makes the repository throw rather than
quietly allocate: a loud failure names the missing work, which is the snapshot
`architecture.md` already describes — read a range, write a derived snapshot, in
one transaction.

### Module boundary

`modules/plan` reads `modules/events`' repository. One direction, deliberately:
a projection reads the log; the log knows nothing about projections. The
reverse import is the one that would make both modules unbuildable alone.

## The migration

`planStateToEvents(state, occurredAt): NewPlanEvent[]` — the inverse, also pure,
also in `shared/finance/fold.ts`.

It emits one `assumption.changed` per assumption that differs from the default
(a log of the defaults would be 50 events saying nothing), the observation
events for every override field, one `expense.recorded` or `income.recorded` per
entry, and one `strategy.toggled` per active strategy.

The property that makes the migration safe is the round trip:

```
state → planStateToEvents → foldPlanEvents → state
```

If it holds for the user's real data, the migration cannot lose anything. It is
verifiable today, without a database, which is why it is in this slice and not
in the client switch.

## Failure guarantees

| Condition | Status | Code |
| --- | --- | --- |
| No session | 401 | `UNAUTHORIZED` |
| Unknown event type in the payload of a new event | 400 | `VALIDATION_ERROR` |
| A stored event with an unknown type | — | ignored and reported, never a 500 |
| More than `FOLD_EVENT_CAP` events | 500 | `INTERNAL_ERROR`, loudly |

A stored event the fold does not recognise cannot be a 500. The log is
immutable and may outlive a type: a deployment that removed a type would make
the whole plan unreadable, which is a far worse failure than one ignored line.

## Scenarios

### Fold (`shared/finance/fold.test.ts`, no database)

| # | Given | Then |
| --- | --- | --- |
| FP-01 | no events | `DEFAULT_ASSUMPTIONS`, empty overrides, no strategies |
| FP-02 | `assumption.changed` on `rent2026` | only that key changed |
| FP-03 | two `assumption.changed` on the same key | the higher `seq` wins |
| FP-04 | the two events in reverse `occurredAt` | the same result — `seq` orders, not time |
| FP-05 | `assumption.changed` on an unknown key | ignored, reported, state untouched |
| FP-06 | `assumption.changed` with `"2100"` for a numeric key | ignored, reported |
| FP-07 | `assumption.changed` with `3` for `tuitionScenario` | applied |
| FP-08 | `assumptions.reset` after three changes | all three gone |
| FP-09 | `balance.observed` twice for one month | the later `seq` wins |
| FP-10 | `salary.observed` and `income.recorded` in one month | `income` replaced **and** an entry added — both, not either |
| FP-11 | `expense.recorded` of 80 | one entry of `-80` |
| FP-12 | `income.recorded` of 80 | one entry of `+80` |
| FP-13 | two entries in a month | both, in `seq` order |
| FP-14 | the entry id | equals the event id |
| FP-15 | `entry.removed` for an existing entry | gone, and the month pruned if nothing else remains |
| FP-16 | `entry.removed` for an unknown id | no effect, no error |
| FP-17 | an `entry.removed` whose `seq` precedes the entry's creation | no effect — the fold applies `seq` order and never looks ahead |
| FP-18 | `override.cleared` | the whole month gone |
| FP-19 | `override.cleared` then `balance.observed` for the same month | the month exists again |
| FP-20 | `bitcoin.skipped` with `false` | the field does not appear (false is not an adjustment) |
| FP-21 | a month whose only adjustment was removed | not a key in the map |
| FP-22 | `strategy.toggled` on then off | not active |
| FP-23 | an unknown stored type | ignored and reported, the rest folded |
| FP-24 | the folded state fed to `runCashflow` | runs and reflects the overrides |

### Migration round trip

| # | Given | Then |
| --- | --- | --- |
| MG-01 | default assumptions | no `assumption.changed` is emitted |
| MG-02 | three changed assumptions | three events, and the fold restores them |
| MG-03 | a state with every override field set | round trip identical up to entry ids |
| MG-04 | the real fixtures (`ACTUAL_BALANCES`) | round trip identical |
| MG-05 | active strategies | round trip identical |
| MG-06 | every event emitted | passes the `POST /events` Zod schema |

MG-06 is the one that makes the migration real: events the fold accepts but the
endpoint rejects would be a migration that only works offline.

### Endpoint (`plan.int.spec.ts`, PostgreSQL in Docker)

| # | Given | When | Then |
| --- | --- | --- | --- |
| PS-01 | a session, no events | `GET /plan/state` | defaults, `count: 0`, `lastSeq: null` |
| PS-02 | three appended events | `GET /plan/state` | the folded state, `count: 3` |
| PS-03 | events of another owner | `GET /plan/state` | they are not in the fold |
| PS-04 | no session | `GET /plan/state` | 401 |
| PS-05 | a corrected balance appended after a later-dated expense | `GET /plan/state` | the correction wins |
| PS-06 | a row inserted directly with an unknown type | `GET /plan/state` | 200, the event reported in `ignored` |

## Out of scope

The client switch. `PlanContext` keeps `localStorage` until the integration gate
can prove this endpoint works — swapping a working local plan for an API that
cannot run on this machine would break the one part of the system the user uses
today, and would do it in exchange for nothing verifiable.

Snapshots, projections stored as rows, and scenario comparison against the
folded actuals.
