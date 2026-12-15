# SDD — the system spec

In this project **SDD** means *spec before test*: before the first assertion you
write purpose, actors, permissions, input and output DTOs, states, data and
migrations, failure guarantees, and the numbered scenarios. Each scenario
becomes a test that cites its identifier in a comment.

The specs **for each slice** are in [`api/docs/specs/`](../../api/docs/specs/) —
seven of them, one per module built. This is the spec **for the system**: what
holds for all of them, and what someone arriving needs to have read before
opening the first.

Read [`braindump.md`](braindump.md) first — it says what is being built and why.
This says what it is made of.

Where this spec and the code disagree, the code is right and this spec has a
defect. Report it.

---

## 1 · Purpose

Store facts about one person's life, link them across domains, and let decisions
be rehearsed before they are made. Three layers, bottom-up: **the Brain**
ingests and links; **the World** is shaped by what the Brain holds; **the
Rehearsal** runs a decision against it.

The system-wide acceptance question is **"the book I read in March led to
what?"** — a traversal, not a lookup.

---

## 2 · Actors and permissions

| Actor | What it is | What it may do |
| --- | --- | --- |
| **Owner** | an account with a valid session | everything that is theirs, nothing that is not |
| **Session** | an opaque Bearer token; the database holds the SHA-256 digest, never the token | identifies the owner |
| **Model** | Ollama, local, behind the `LanguageModel` interface | `embed`, `complete`. Decides nothing |

**The ownership rule, which is the easiest one to break without producing an
error:** no query leaves a repository without `user_id` in the predicate. The
owner is never projected into a DTO — a caller only ever sees their own, so the
field carries no information and exposes the identifier.

One user today. The database has assumed several since the first migration,
because retrofitting ownership is the expensive kind of change.

---

## 3 · Shape, and where SOLID actually lands

A modular monolith: one process, one database, modules with explicit boundaries
([ADR-001](decisions.md), [ADR-002](decisions.md)).

| Piece | Knows about | Never knows about |
| --- | --- | --- |
| `client/` | three.js, React, the lobby | SQL, policy |
| `api/` | HTTP, Zod, Drizzle, policy | domain mathematics |
| `shared/` | pure domain mathematics | React, Express, the database |

**The rule that holds it up:** `shared/` imports nothing from `api/` or
`client/`. That is what lets the same engine run in the browser and on the
server, and what lets the engine's tests run with no database — over six hundred
of them, in seconds.

Every API module has the same anatomy:

```
modules/<domain>/
├── <domain>.routes.ts           method, path, middleware
├── <domain>.controller.ts       validates input, calls the service, maps the DTO
├── <domain>.schemas.ts          Zod for everything consumed
├── <domain>.service.ts          policy, ownership, transactions
├── <domain>.repository.ts       Drizzle; no query without the owner
├── <domain>-response.dto.ts     the public projection, no I/O
└── <domain>.md                  contract, invariants, what not to do
```

SOLID is not a section in this project; it is that table and this anatomy. Named
explicitly, because "we follow SOLID" is not a claim anyone can check:

| | Where it is enforced, and how you would notice it broken |
| --- | --- |
| **S**ingle responsibility | one file per role in every module. A controller that touches SQL, or a repository that returns a DTO, is the violation — and both are visible in a diff |
| **O**pen/closed | a new domain is a new folder with the same seven files; no existing module changes. See *How a domain is born* in [`architecture.md`](architecture.md) |
| **L**iskov | the only polymorphic boundary is `LanguageModel`. Ollama and a remote model are interchangeable because the contract is two functions and a guard that checks the result, not a base class |
| **I**nterface segregation | that interface has **two** operations, `embed` and `complete`. Not a client for a model vendor's API |
| **D**ependency inversion | services depend on the `LanguageModel` interface and on repository functions, never on an HTTP client or on Drizzle directly. The database arrives through `request-database.ts`, which is what lets the integration gate swap the target |

What this project deliberately does **not** do, because it looks like SOLID and
is not: generic repositories mirroring the ORM, a DI container, an event bus,
CQRS, classes with `.execute()` for simple operations, or any abstraction
introduced before the second real case.

---

## 4 · States and data

Seven tables, in PostgreSQL with `pgvector`:

| Table | What it holds |
| --- | --- |
| `users`, `sessions` | identity; bcrypt cost 10, the session digest, never the token |
| `plan_events` | the **immutable** log of the plan: every fact, never a total |
| `entities` | the common core — identity, owner, `kind`, title |
| `relations` | the edges, with `strength`; this is the graph, inside Postgres |
| `documents`, `chunks` | vector memory; the `model` column is a **predicate**, not a note |

Three properties that are not up for negotiation:

- **The plan is a fold, not a spreadsheet.** Writes enter only through
  `POST /events`; `GET /plan/state` serves the state folded from the log. The
  property that makes migration safe — `state → events → fold → state` — is
  verifiable without a database, and is verified.
- **Vectors from different models are not comparable.** Search filters by the
  model that produced them. Changing `EMBEDDING_MODEL` means re-ingesting.
- **Ingestion is one transaction with the model call outside it.** A slow model
  must not hold a database transaction open.

### Why there is no Redis, no Kafka, no Mongo, no Neo4j

The PRD asks for six data systems — Neo4j for the graph, PostgreSQL for
relational, MongoDB for documents, Pinecone for vectors, Redis for cache, Kafka
for events. This project runs one.

That is [ADR-002](decisions.md), and the reason is in the question the system
exists to answer: *"how does the book I read connect to the project I started
and the money I spent?"* is a `JOIN`, and there is no `JOIN` across six
databases. Six systems mean six consistency models, six backups, and six ways
for the data to drift apart.

Redis specifically: **no measured cache problem.** Adding a cache before there
is a latency number to point at buys a second source of truth and an
invalidation bug. When there is a measurement, this decision gets revisited —
with the measurement in it.

---

## 5 · The contract

REST with OpenAPI 3.1 ([ADR-003](decisions.md)), not tRPC — the contract has to
be readable by Python and by an MCP client, not only by TypeScript.

The document is [`api/docs/openapi.yaml`](../../api/docs/openapi.yaml), it is
valid, and it is written by hand rather than generated: a generated contract
documents what the code happens to do, and the point of a contract is to say
what the code is *supposed* to do.

| Surface | Routes |
| --- | --- |
| Identity | `POST /auth/register` · `POST /auth/login` · `GET /auth/me` · `DELETE /auth/session` |
| The plan | `POST /events` · `GET /events` · `GET /plan/state` |
| The graph | `/entities` (CRUD) · `/entities/{id}/relations` · `/entities/{id}/chains` |
| The Brain | `POST /documents` · `GET /documents` · `GET /memory/search` · **`GET /memory/recall`** |
| The explanation | `POST /intelligence/explain` |

`GET /memory/recall` is the route that answers §1's question: the vector search
finds the door in, the graph says where it led, and the ranking is
`similarity × strength × 0.7^hops`. The `0.7` is a named calibration with two
tests holding it.

**Sessions are opaque Bearer tokens, not JWT** ([ADR-004](decisions.md)). A JWT
cannot be revoked: a stolen token stays valid for its whole window. A row in
`sessions` is deleted and the token is dead on the next request.

---

## 6 · Observability

Structured logging with **Pino**, in `api/src/logging/logger.ts`, mounted in
`api/src/app.ts`.

| | |
| --- | --- |
| **Format** | JSON, one object per line. Pretty-printing is a development concern and belongs nowhere near production output |
| **Redaction** | configured on the logger, not at the call sites. Authorization headers, cookies, tokens and password fields never reach a log line |
| **Correlation** | `pino-http` attaches a request id to every line a request produces |
| **Never logged** | credentials and token values — *enforced* by the redaction config above. Document bodies and chunk text — **a rule, not yet a guard**: nothing stops a future call site from logging a chunk, and the day the connectors land this needs to become a lint rule or a typed logger |

`console.*` is not application logging and the norm forbids it. Health is
`GET /health`. There is no metrics stack and no tracing, for the same reason
there is no Redis: nothing has been measured that needs them.

---

## 7 · Failure guarantees

| Guarantee | How it is met |
| --- | --- |
| A known error meets the contract | `AppError` carries `code`, status and `details`; everything else becomes a generic 500 |
| The driver's error is never trusted | `errors/driver-error.ts` walks the `cause` chain — Drizzle wraps `pg`'s error, and an untreated 23505 goes out as a 500 |
| A rejected mutation changes nothing | the unchanged state is proven; a status code is not enough |
| No credentials in the log | Pino redaction, as above |
| **No invented numbers** | `verifyAnswer`: an answer producing a number that was not given returns **502** with the list, and is not delivered. Rounding counts as inventing |

---

## 8 · System scenarios

Numbered so tests can cite them. These are the system's; each slice's are in its
own spec.

| # | Scenario | State |
| --- | --- | --- |
| SYS-1 | One owner neither reads nor alters another owner's rows, and the state is unchanged | written; the gate exercises it |
| SYS-2 | A wrong, malformed, expired or revoked token opens nothing | written; the gate exercises it |
| SYS-3 | The same financial engine gives the same result in the browser and on the server | **verified**, without a database |
| SYS-4 | `state → events → fold → state` returns the original state | **verified**, without a database |
| SYS-5 | A model answer containing a number that was not given never reaches the user | **verified**, without a network |
| SYS-6 | A chain containing a cycle terminates, and ordering by strength is stable | **verified**, without a database |
| SYS-7 | A question finds the right document, and the graph says where it led | exercised only against a deterministic model; a real Ollama is still missing |
| SYS-8 | Every visible object in the world traces back to a document, an entity or an event | **not yet a test.** Two parts of the world are projections; the rest is hand-placed, so this scenario cannot pass yet and says so |

---

## 9 · How work gets done here: SDD → TDD

Four steps, in this order, none decorative.

1. **SDD.** The slice's spec, before the first test: purpose, actors,
   permissions, DTOs, states, data and migrations, failure guarantees, numbered
   scenarios.
2. **Red, proven.** Run the test before an implementation exists and keep what
   failed. *The behavioural assertion has to fail for the right reason* — a
   missing module, a compile error, a dirty database or Docker being down **are
   not Red**; they are the test not having run. When the behaviour already
   works, you write a characterisation test and say that is what it is. You do
   not manufacture a failure.
3. **Green, minimal.** The smallest implementation that passes the same test,
   without weakening the assertion, skipping the sad path, or adding a
   dependency to route around the failure.
4. **The gate.** Real PostgreSQL. **No alternative database counts** — not
   SQLite, not in-memory, not a mocked ORM, not the application's own database.
   If there is no database, the gate reports **blocked**; it is not substituted
   and it is not declared green.

The target is validated before any connection: `NODE_ENV=test`, an explicit
`DATABASE_URL_TEST`, the service port and the exact database name. A `_test`
suffix proves nothing — a production database called `app_test` would exist and
would be truncated by the suite. See `api/src/db/test-target.ts`.

No coverage target ([ADR-008](decisions.md)). What is required is the sad path
proven, not a percentage.

| Rule | Happy path | Sad path |
| --- | --- | --- |
| Authentication | a valid session works | wrong, malformed, expired, revoked |
| Authorisation | the owner reads and writes | another owner neither sees nor alters; state unchanged |
| Validation | valid input, ISO dates | missing fields, broken JSON, unknown field |
| Persistence | correct rows and constraints | known conflict, rollback with no partial write |
| Errors | a known error meets the contract | an unexpected exception gives a generic 500 |

```powershell
pnpm test                      # the pure engines: no network, no database
pnpm check                     # typecheck, client and API
pnpm test:integration:pglite   # the gate: brings up, migrates, tests, shuts down
```

Naming, imports, errors, logs and commits: [`conventions.md`](conventions.md).
**Commits and code comments are written in English.**

---

## 10 · Branches, tags and releases

[ADR-008](decisions.md) settled this for one programmer and wrote down when to
look again: *"revisit when there is a team"*. There is one now, so this section
is **new policy, not current practice** — the repository has a single branch and
not one tag. Everything below starts with the first shared commit.

### Branches

| | |
| --- | --- |
| `master` | the trunk, and always green: `pnpm test`, `pnpm check`, `pnpm build` |
| Work branches | `<type>/<short-kebab-case>`, the type matching the commit type: `feat/world-from-brain`, `fix/driver-error-cause`, `docs/connector-privacy` |
| Lifetime | short. A branch that outlives a week is a scoping problem, not a merge problem |

No Git Flow — no `develop`, no `release/*`, no `hotfix/*`. Those exist to serve
several versions in production at once, and there are none. Five branch types
for a team of this size is ceremony without a function.

### Pull requests

**This is what actually changes now that there is a team.** Every change to
`master` goes through a pull request, including the author's own. A PR is
expected to say:

1. **Which scenario it serves** — `SYS-4`, or an identifier from the slice's
   spec in [`api/docs/specs/`](../../api/docs/specs/). Work that serves no
   scenario needs a spec first, not a review.
2. **Red, proven** — for new behaviour, what failed and why that was the right
   reason. For behaviour that already worked, say it is a characterisation test.
3. **Which gates ran.** `pnpm test` and `pnpm check` always. The integration
   gate if the API was touched; if it could not run, the PR says **blocked**
   rather than green.

There is no CI yet, so today those gates run on the author's machine and the PR
reports them honestly. **The first `.github/workflows` is a priority of its own**
precisely because "it ran on my machine" stops being verifiable the moment a
second person pushes.

Coverage still has no target, and that part of ADR-008 stands. If it ever gets
measured, it is measured **on the diff**, not on the total.

### Tags

Annotated tags, on `master` only, `v<major>.<minor>.<patch>`, starting from the
`0.1.0` already in `package.json`.

Pre-`1.0` means exactly one thing: **the contract may still change.** Routes,
DTOs and table shapes are not promises yet.

A tag in this repository is a claim about three things at once, and all three
have to hold:

| The tag says | Checked by |
| --- | --- |
| The code works | the integration gate ran **green** on that exact commit |
| The documents describe it | [`braindump.md`](braindump.md), this file and [`tarefas.md`](tarefas.md) match what the code does at that commit |
| Nothing personal is in it | the rules in [`dados-pessoais.md`](dados-pessoais.md) hold for the tree being tagged |

**Never tag a commit whose gate reported blocked.** A version that cannot be
verified is worse than no version, because the number implies someone checked.

`1.0.0` is not a date, it is a condition: the connectors exist, a real ingest has
run end to end, and the data model survived it without a migration that
destroys history.

### Reviews

One reviewer is enough; nobody merges their own PR once there are two people who
can read it. What a review is looking for, in order: the ownership predicate,
the sad path, and whether a number that reaches a screen can be traced to a
fact. Style is the formatter's job, not a reviewer's.

---

## 11 · What this spec does not cover

- **The art and the lobby.** They are the application's form, not a theme, and
  have their own documents: [`lobby.md`](lobby.md),
  [`lobby-assets.md`](lobby-assets.md), [`sombra.md`](sombra.md).
- **What is left to build, and in what order.** [`tarefas.md`](tarefas.md) is
  the whole project — done, to do, and the debt.
- **The connectors** (WhatsApp, Instagram, LinkedIn, folders). They do not
  exist. The pipeline ingests documents; nothing yet brings them, and this is
  the slice with the most open privacy decisions — see
  [`braindump.md`](braindump.md).
- **World generation from the Brain.** SYS-8 is the scenario; there is no spec
  for it yet, and writing one is the next real design job.
