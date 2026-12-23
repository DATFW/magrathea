# Code conventions

The base is the Protel `scalable-node-rest` standard. What is here are its rules
applied to this project, plus the decisions the standard leaves open.

## Language

| What | Language |
| --- | --- |
| Code comments | **English** |
| Commit messages | **English**, in Conventional Commits |
| Identifiers, file names, API errors, OpenAPI contract | **English** |
| Documentation in `docs/atlas/` and `api/docs/` | **English** |

This changed. The previous rule put comments in Portuguese, and the reason was
written down: *"the project has one author, who thinks in Portuguese, and the
comments exist for him to read a year from now"*. That reason expired the day the
project gained more people — a comment that half the team can't read is worse
than none, because it gives the impression the code is explained.

**The change goes forward, not backward.** There are thousands of lines of
Portuguese comments in the repository, and translating them in bulk would be a
huge diff with not a single test protecting it. What you touch gets translated:
the file you open to change leaves in English.

The documents are in English too, for a practical reason: the repository is going
to be public. A translation that diverges from the original is a defect, and is
reported like any other.

## Files and names

| Thing | Pattern | Example |
| --- | --- | --- |
| Module files | `<domain>.<role>.ts` | `finance.service.ts` |
| DTO | `<domain>-response.dto.ts` | `event-response.dto.ts` |
| React components | PascalCase | `MonthCard.tsx` |
| Engines and utilities | camelCase | `scenarios.ts`, `brLoan.ts` |
| Engine tests | `<name>.test.ts` | `engine.test.ts` |
| API tests | `<name>.spec.ts` | `health.spec.ts` |
| Integration tests | `<name>.int.spec.ts` | `events.int.spec.ts` |
| Tables and columns | snake_case | `plan_events`, `occurred_at` |
| Contract fields | camelCase | `occurredAt`, `nextCursor` |

The `.test.ts` / `.spec.ts` / `.int.spec.ts` split is not cosmetic: they are
three suites with different dependencies. `pnpm test` runs the first two and
needs nothing; the third needs Docker. Mixing them would make the most common
command fail when the database isn't running, hiding the difference between "the
code is wrong" and "the database isn't running".

## Imports

ESM with `NodeNext`. **Relative imports carry an explicit `.js`**, even when
pointing at `.ts`:

```ts
import { runCashflow } from "./engine.js";
```

It is not optional and it is not a typo — it is how Node resolves ESM. The
client's `tsconfig` uses bundler resolution and forgives the omission; the API's
does not. That is how twelve files in `shared/finance/` showed up without an
extension and only the API caught them.

Aliases: `@shared/*` for `shared/`, `@/*` for `client/src/`. Never `../../..`.

## Comments

Comment **reasons**, not mechanics.

```ts
// Bad: increments the counter
counter++;

// Good: the limit is the size of the tree — a circular reference stops here
// instead of hanging the interface.
while (current && chain.length <= tree.length) {
```

Always worth a comment: a security guard, a transaction boundary, a timeout, an
idempotency key, a compatibility constraint, and any place where the obvious is
wrong.

Not worth it: repeating the signature, explaining syntax, or commented-out dead
code.

A complex file gets a `.md` next to it when the contract doesn't fit in a top
comment. An important folder gets a `README.md` with its owner, allowed
dependencies, entry points and where the tests are.

## Errors

An `AppError` with a stable code, a final four-argument handler, and nothing else
writing error bodies.

| Code | Status | When |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400, 413, 415 | input refused |
| `UNAUTHORIZED` | 401 | no valid session |
| `FORBIDDEN` | 403 | session, but no right |
| `NOT_FOUND` | 404 | route or resource |
| `CONFLICT` | 409 | known constraint violation |
| `INTERNAL_ERROR` | 500 | everything else |

Only an `AppError` passes through with its message. Any other error becomes a
generic 500, with the diagnosis only in the correlated log. Never trust the
`status` or the `message` of an arbitrary error — that is how internal details
leak.

Constraint violations are mapped **by the constraint name**, never by the text of
the driver's message.

## Logs

Pino. `console.*` is not application logging — it is debugging someone forgot.

Always redact: `authorization`, `cookie`, `password`, `token`. Never log raw
request payloads: in a system that holds finances and conversations, the log
becomes a second copy of the data, without the same controls.

## Ownership

**No query without the owner in the predicate.** Not for reading, not for
writing, not "just to count".

While there is no authentication, the actor comes from a middleware that reads a
single owner from configuration. When authentication comes in, that middleware is
replaced — and no SQL changes. That is the test that the rule was respected: if
the authentication slice forces changes to repositories, the rule was broken
somewhere.

The owner is never projected in a DTO. Callers only see what is theirs, so the
field carries no information and exposes the identifier.

## Tests

### SDD before TDD

Before the first test, the spec: purpose, actors, permissions, input and output
DTOs, states, data and migrations, failure guarantees, and the numbered scenarios
with an identifier. Each scenario becomes a test that cites the identifier in its
comment.

### Red has to be proven

Run the test before the implementation exists and keep what failed. **The
behavior assertion has to fail for the right reason.** A missing module, a
compile error, Docker down or a dirty database are not Red — they are the test
not having run.

When the behavior already works, write a characterization test and say that is
what it is. Don't fabricate a failure.

### Green is the minimum

The smallest implementation that makes the same test pass, without weakening the
assertion, without skipping the sad path, without adding dependencies to work
around the failure.

### The integration gate

Real PostgreSQL, in Docker, locally and in CI. **No alternative database
counts** — not SQLite, not in-memory, not a mocked ORM, not the application's
database.

```powershell
pnpm test:db:up
pnpm db:test:migrate
pnpm test:integration
pnpm test:db:down
```

The target is validated before any connection: `NODE_ENV=test`, an explicit
`DATABASE_URL_TEST`, the Docker service's port and the exact database name. A
`_test` suffix proves nothing — a production database called `app_test` could
exist and would be truncated by the suite. See `api/src/db/test-target.ts`.

If Docker is not available, the gate is reported **blocked**. The database is not
substituted and it is not declared green.

### What gets tested

| Rule | Happy path | Sad path |
| --- | --- | --- |
| Authentication | a valid session works | wrong, malformed, old, revoked token |
| Authorization | the owner reads and writes | another owner neither sees nor changes; state unchanged |
| Validation | valid input, ISO dates | missing fields, broken JSON, unknown field |
| Persistence | the right rows and constraints | known conflict, rollback with no partial write |
| Errors | a known error meets the contract | an unexpected exception gives a generic 500 |

For a refused mutation, prove that **nothing changed** — the status code is not
enough.

### Engines

The engines in `shared/` are tested without a database and without a network.
They are pure.

When a default value changes, the historical tests must not break: they pin the
scenario of the time. That is what `shared/finance/fixtures.ts` is for — changing
`DEFAULT_ASSUMPTIONS` broke 26 tests at once before it existed.

**No test reads `defaults.ts`.** The frozen scenarios are in `fixtures.ts` with
literal values, and the application's seed can be replaced without touching a
test. This is not tidiness: today's seed is one person's real facts and has to
go — [`dados-pessoais.md`](dados-pessoais.md).

## Commits

Conventional Commits, in English:

```
feat(finance): add scenario wizard
fix(api): mount static files before the 404 handler
docs(atlas): record the architecture decisions
refactor(plan): extract the surface builder
test(events): cover the swallowed-decision guard
```

The history has a stretch of messages in Portuguese, from when the project had a
single author. It is not rewritten — rewriting history to tidy up the prose is
trading an annoyance for a risk. From here on, English.

Main branch and feature branches. No Git Flow — see [ADR-008](decisions.md).

## What not to do

- Generic repositories that mirror the ORM.
- A dependency injection container, an event bus, CQRS.
- Classes with `.execute()` for simple operations.
- Abstracting before the second real case.
- A DTO reused as an insert payload.
- `float` for money. Cents, as an integer.
- Lists with no limit and no ordering.
- A transaction with an HTTP request inside it.


## Diagrams

The documentation's diagrams are **PNGs generated by code**, in
`scripts/diagrams.py`, and saved in `docs/atlas/diagrams/`.

    python -I scripts/diagrams.py

They are not drawn by hand in an external tool. The reason is the same one that
makes the art palette be extracted from the atlas instead of written by hand: a
drawing kept separately goes out of date silently the day the architecture
changes, and from then on there are two versions and nobody knows which is the
true one. Being code, the diagram lives next to what it describes and fixing it
is one line.

Two rules for whoever touches them:

- **color says what is proven.** Green is exercised by tests; orange is written
  and never exercised. A diagram that hides that difference lies by omission, and
  it is precisely the distinction this project makes everywhere;
- **no new dependencies.** PIL, which was already here, is used. Draw at double
  size and scale down, so the edges come out smooth without depending on the
  system's text antialiasing.
