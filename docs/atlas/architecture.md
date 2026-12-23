# ATLAS architecture

The reasons for each choice are in [`decisions.md`](decisions.md). This document
describes what gets built, not why the rest was discarded.

## What ATLAS is

An application that keeps facts about a person's life, links them across
domains, and lets them simulate decisions before making them.

What sets it apart from a Notion or a task manager is not the interface: it is
that context accumulates and can be queried. The question the system exists to
answer is not *"how much did I spend on books?"* — it is *"the book I read in
March led to what?"*.

![The ATLAS architecture](diagrams/arquitetura.png)

> The diagrams are drawn by `scripts/diagrams.py` and live in `diagrams/`. They
> are code and not files from a drawing tool, for the same reason the art
> palette is extracted from the atlas instead of written by hand: a drawing made
> separately goes out of date silently, and then nobody can say which of the two
> versions is the true one.

## Architectural direction

**A modular monolith.** One process, one database, modules with explicit
boundaries. A separate worker when there is real asynchronous work.

```
atlas/
├── api/
│   ├── src/
│   │   ├── app.ts                  Express composition; no listen()
│   │   ├── server.ts               process start and stop
│   │   ├── worker.ts               jobs, when they exist
│   │   ├── config/                 environment, read once
│   │   ├── db/
│   │   │   ├── schema/             one file per domain
│   │   │   ├── client.ts           pool
│   │   │   └── test-target.ts      test target guard
│   │   ├── errors/                 AppError + 4-argument handler
│   │   ├── logging/                Pino, with credentials redacted
│   │   ├── middlewares/            session, actor, transport limits
│   │   ├── intelligence/
│   │   │   ├── language-model.ts   the interface; two operations
│   │   │   ├── ollama.ts           local implementation
│   │   │   ├── remote.ts           HTTP implementation
│   │   │   └── router.ts           picks per task
│   │   ├── memory/                 (built in modules/memory)
│   │   │   ├── ingest.ts           document → chunks → vectors
│   │   │   ├── retrieve.ts         similarity search + relations
│   │   │   └── graph.ts            retrieval by relations (see modules/entities)
│   │   └── modules/
│   │       ├── auth/
│   │       ├── entities/            common core + relations
│   │       ├── finance/
│   │       ├── knowledge/
│   │       ├── memory/              documents, chunks, vector search
│   │       ├── plan/                projection: the fold of the log
│   │       ├── projects/
│   │       ├── routine/
│   │       └── simulation/
│   ├── drizzle/                    versioned SQL migrations
│   ├── docs/                       openapi.yaml, specs, runbooks
│   └── tests/
├── client/                         React + Vite
├── shared/                         pure engines, used by both
│   ├── finance/                    engine, scenarios, wizard, surface
│   ├── graph/                      path composition and cycle detection
│   ├── memory/                     chunks, and the combination with the graph
│   └── <domain>/                   one per domain with its own computation
└── docs/atlas/                     these documents
```

Every module has the same anatomy:

```
modules/<domain>/
├── <domain>.routes.ts           method, path, middleware
├── <domain>.controller.ts       validates input, calls the service, maps the DTO
├── <domain>.schemas.ts          Zod for everything consumed
├── <domain>.service.ts          policy, ownership, transactions
├── <domain>.repository.ts       Drizzle; no query without the owner
├── <domain>-response.dto.ts     public projection, no I/O
└── <domain>.md                  contract, invariants, what not to do
```

## Boundaries

| Layer | Knows about | Never knows about |
| --- | --- | --- |
| Routes | method, path, middleware | SQL, policy |
| Controller | Zod, DTO, status codes | SQL, business decisions |
| Service | policy, ownership, transactions | Express, serialization |
| Repository | Drizzle, predicates, projections | HTTP, DTO |
| DTO | the public shape | I/O, permissions |
| Engine (`shared/`) | domain math | React, Express, database |
| Intelligence | the `LanguageModel` interface | domain rules |

The rule that keeps this standing: **`shared/` imports nothing from `api/` or
`client/`.** That is what lets the same engine run in the browser and on the
server, and lets the engine tests run without a database.

## Data model

### Common core and per-domain tables

Every entity has a core — identity, owner, type, timestamps — and its own table
with its columns and its constraints.

```sql
create table entities (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  kind        text not null,          -- 'book', 'project', 'investment', …
  title       text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index entities_user_kind_idx on entities (user_id, kind);

create table books (
  entity_id   uuid primary key references entities(id) on delete cascade,
  author      text not null,
  pages       integer check (pages > 0),
  finished_at date
);

create table investments (
  entity_id     uuid primary key references entities(id) on delete cascade,
  amount_cents  bigint not null check (amount_cents >= 0),
  currency      char(3) not null,
  acquired_at   date not null
);
```

The core is what makes it possible to link domains without knowing them. The own
tables are what make it possible to require an investment to have an amount.

Money in cents, as an integer. Never `float`.

### Relations: the graph inside Postgres

```sql
create table relations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  source_id   uuid not null references entities(id) on delete cascade,
  target_id   uuid not null references entities(id) on delete cascade,
  kind        text not null,          -- 'inspired', 'funded', 'required', …
  weight      real not null default 1,
  created_at  timestamptz not null default now(),
  constraint relations_edge_unique unique (source_id, target_id, kind),
  constraint relations_no_self check (source_id <> target_id),
  constraint relations_weight_range check (weight >= 0 and weight <= 1)
);
create index relations_source_idx on relations (user_id, source_id);
create index relations_target_idx on relations (user_id, target_id);
```

The PRD's chain — book → note → project → study → promotion → investment — is a
recursive traversal:

```sql
with recursive chain as (
  select target_id, kind, 1 as depth
    from relations where source_id = $1 and user_id = $2
  union all
  select r.target_id, r.kind, c.depth + 1
    from relations r
    join chain c on r.source_id = c.target_id
   where r.user_id = $2 and c.depth < 5
)
select * from chain;
```

The depth limit is not optional. Without it, a cycle — and there will be cycles —
runs forever. The limit goes **in** the recursion: filtering it afterwards is not
the same thing, because the recursion would already have run.

The database answers what is reachable; composing the paths — the product of the
weights, cycle detection, the cap on chains and the ordering — is a pure engine
in `shared/graph/chains.ts`, with its tests running without Docker. It is built:
see [`entities.md`](../../api/src/modules/entities/entities.md).

### Events

What happens is recorded as an immutable fact, not as a change of state. It
already exists in `api/src/db/schema.ts` for the financial plan, and it
generalizes to the other domains with the same shape: `seq` as the total order,
`occurred_at` separate from `recorded_at`, payload validated before it goes in.

A correction is a new event. Never an `UPDATE`.

### Vector memory

```sql
create table chunks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  document_id   uuid not null references documents(id) on delete cascade,
  position      integer not null,
  content       text not null,
  embedding     vector(768) not null,
  model         text not null,          -- which model generated this vector
  created_at    timestamptz not null default now()
);
create index chunks_embedding_idx on chunks
  using hnsw (embedding vector_cosine_ops);
```

The `model` column exists because vectors from different models are not
comparable. Without it, switching embedding model corrupts search silently — the
results keep appearing, they just stop making sense.

And the column existing is not enough: search **filters** on it. It is built,
with `documents` beside it and the chunking in a pure engine — see
[`memory.md`](../../api/src/modules/memory/memory.md).

## The cognitive layer

![The cognitive cycle](diagrams/ciclo-cognitivo.png)

```
request
  │
  ├─ interpret      LLM: what does this want?
  ├─ retrieve       memory: vectors + relations + records
  ├─ compute        pure engine: the number
  └─ explain        LLM: what does the number mean
```

The LLM shows up at the ends. The middle is deterministic and tested. A domain
module never imports a vendor SDK — it talks to `LanguageModel`:

```ts
export interface LanguageModel {
  complete(prompt: Prompt, options?: CompleteOptions): Promise<string>;
  embed(texts: string[]): Promise<{ vectors: number[][]; model: string }>;
}
```

Two operations. Each operation added is a tie to the vendor that inspired it.

It is built: the interface, the Ollama adapter, and the guard that checks the
count and the dimension before anyone pairs a vector with a chunk. The adapter
sends one text per request — with the vectors in another order, nothing fails,
search keeps answering with confidence, and embeddings are immutable.

## Simulation

The most mature part of the system, because it is already built and tested:

| Piece | Where | What it does |
| --- | --- | --- |
| Engine | `shared/finance/engine.ts` | projects 66 months; 99 tests against the original spreadsheet |
| Decisions | `shared/finance/scenarios.ts` | tree, fold from root to leaf, metrics, ranking |
| Wizard | `shared/finance/wizard.ts` | one question at a time, with its effect beside it |
| Fold | `shared/finance/fold.ts` | events → plan state, and the reverse for the migration |
| Sensitivity | `shared/finance/surface.ts` | two inputs → one output, with the break-even line |

The shape generalizes: a simulable domain needs a state, decisions that transform
it, and comparable metrics. The PRD's Time Capsule is this structure with more
domains and a different interface — not a new system.

Two things the current implementation has already taught, which hold for any
domain:

**A recorded fact cannot be simulated.** `swallowedByActuals` exists because a
scenario that moves money in a month already reconciled sees its decision erased
by the bank statement — and rises to the top of the ranking with a right number
and a wrong conclusion. Any domain with reconciliation will have this problem.

**The metric saturates.** The minimum balance never goes above the worst real
balance already recorded, because a closed month is a fact. A metric that
saturates is not a defect, but whoever reads it needs to know where the ceiling
is.

## Transactions and effects

Today there are none: appending an event is one row.

The first real boundary comes with projections — reading a range of events and
writing a derived snapshot has to be a transaction, or a concurrent append
produces a snapshot that matches no state at all.

External effects (sending, publishing, calling a third-party API) stay outside
the transaction and are recorded as events with their own state. A transaction
cannot have an HTTP request inside it.

## How a domain is born

1. **Spec** in `api/docs/specs/<domain>.md`: purpose, actors, permissions, input
   and output DTOs, states, data and migrations, failure guarantees, and the
   numbered scenarios.
2. **OpenAPI** updated in the same step. The contract is part of the spec.
3. **Test** for the first scenario. Run it and **prove the Red** — the behavior
   assertion has to fail for the right reason. A missing module or a compile
   error is not Red.
4. **Migration**, Drizzle schema, repository with the owner in every predicate.
5. **Service**, controller, routes — the minimum for Green.
6. **Pure engine** in `shared/<domain>/` if there is computation. Tested on its
   own, without a database.
7. **Refactor** with the tests green; run typecheck, lint, build and the
   integration suite against Postgres in Docker.
8. **`<domain>.md`** with the invariants that aren't obvious in the code.

Step 3 is the one that is not skipped. It is the difference between a test that
proves something and a test that tags along with the code.
