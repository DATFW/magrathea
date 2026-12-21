# Architecture decisions

Each decision has its context, the decision, the reason, what it costs, and what
would make it be revisited. None is irreversible; all are expensive to reverse
late.

When the **brain dump**, the **Final PRD** and the prototype disagree, the order
of authority is: brain dump (it is the author's intent) → the Protel
`scalable-node-rest` standard → prototype. The PRD counts for the domain model
and the product vision, not for infrastructure.

---

## ADR-001 · Modular monolith, not microservices

**Context.** The PRD asks for "a microservices approach" with Kubernetes,
serverless and gRPC. The brain dump says the opposite: *"There is no need to
spread every component across microservices."* So does the Protel standard:
*"Do not split processes or databases without a real deployment, reliability,
scaling or ownership need."*

**Decision.** One application. Modules per domain, with explicit contracts.
A separate worker only when there is asynchronous work that needs to scale or
stop on its own.

**Why.** ATLAS has one user. Microservices solve no problem that exists here and
create three that don't: consistency across databases, network latency inside a
single operation, and one deploy pipeline per service. The cost is paid now; the
benefit only arrives with separate teams working on the same system.

**Cost.** If a domain really needs to scale on its own, the split will be made
later. Making it later is possible — the modules have boundaries. Merging
microservices that should never have been split is much more expensive.

**Revisit when.** More than one developer works on different domains at the same
time, or a domain has a genuinely different load profile (heavy local inference
is the obvious candidate).

---

## ADR-002 · One database: PostgreSQL with pgvector

**Context.** The PRD lists Neo4j for the graph, PostgreSQL for relational data,
MongoDB for documents, Pinecone/Weaviate for vectors, Redis for cache and Kafka
for events. Six systems. The brain dump: *"PostgreSQL can be the first database
to represent these relationships. There is no need to introduce a separate graph
database at the start."*

**Decision.** PostgreSQL 16, with `pgvector` for embeddings. The knowledge graph
lives in an edges table. Documents live in `jsonb` when they truly have no shape,
and in columns when they do. No Redis, no Kafka, no Mongo, no Neo4j.

**Why.** Six databases mean six consistency models, six backups, six ways for
information to drift out of sync — and no `JOIN` between them. The question that
defines ATLAS, *"how does the book I read connect to the project I started and
the money I spent?"*, is a relational question. In one database it is a `JOIN`.
In six, it is application code reconciling by hand what an index used to do.

Postgres does recursion (`WITH RECURSIVE`) for graph traversal, vector similarity
with `pgvector`, and documents with `jsonb`. At the scale of one user, none of
the specialists gains enough to pay for its own existence.

**Cost.** Very deep graph traversals are more verbose than in Cypher. Above a few
million vectors, `pgvector` falls behind a dedicated index.

**Revisit when.** A real graph traversal goes beyond ~5 hops and gets slow with
real data, or vector memory goes beyond ~1 million chunks. Measure first; neither
condition is close.

---

## ADR-003 · REST with OpenAPI 3.1, not tRPC

**Context.** The prototype uses tRPC. The Protel standard sets *"OpenAPI 3.1 is
the versioned HTTP contract for this profile"* and validates all input with Zod.

**Decision.** REST under `/api/v1`, with `docs/openapi.yaml` as the versioned
contract. tRPC goes.

**Why.** tRPC gives end-to-end types without writing a contract — as long as the
client is TypeScript and lives in the same repository. ATLAS will not stay that
way: the brain dump plans Python agents with LangChain and MCP integration, and
the PRD plans mobile. A contract that only exists as TypeScript types is readable
by none of them.

There is a real loss: with REST the types are written twice, in the Zod schema
and in OpenAPI. It is worth it because the contract becomes an artifact that is
read, versioned and validated in CI — and because a client that isn't TypeScript
stops being a problem.

**Cost.** More code per endpoint. Risk of OpenAPI drifting from Zod, mitigated by
validating the contract in the same step as the tests.

**Revisit when.** Probably never. If OpenAPI starts drifting a lot, generate it
from the Zod schemas instead of going back to tRPC.

---

## ADR-004 · Opaque Bearer sessions, not JWT

**Context.** The prototype issues JWTs valid for 7 days. The Protel standard:
*"Default for new native credential auth is opaque Bearer sessions with DB
validation, rotation and bcrypt passwords."*

**Decision.** An opaque token, stored hashed in `sessions`, validated against the
database on every request, rotated on renewal. Passwords with bcrypt.

**Why.** A JWT cannot be revoked. If the token leaks, it is valid until it
expires — seven days, in the prototype — and there is nothing to do but rotate
the secret and end everyone's sessions. For a system that holds someone's
finances, conversations, documents and personal memory, a seven-day window
without revocation is not an acceptable compromise.

The advantage of JWT is not going to the database. In a system with one user,
that read is a unique index — microseconds. It would be buying an optimization
that isn't needed with a security property that is.

**Cost.** One read per authenticated request.

**Revisit when.** There are services validating tokens without access to the
database. Even then, the answer is probably a short-lived token next to the
session, not instead of it.

---

## ADR-005 · Per-domain tables, not a generic object

**Context.** The prototype has an `intelligent_objects` table with an enum of 19
types (`Book`, `Project`, `Person`, `Habit`, `Investment`, `Goal`, …), a
`title`, a `description`, a `content` and a `metadata jsonb`. The PRD describes
the same in prose: "everything is represented as an intelligent object".

**Decision.** A common core — identity, owner, type, timestamps — plus one table
per domain with its own columns and its own *constraints*. What is genuinely
shapeless stays in `jsonb`; the rest are columns.

**Why.** The abstraction is seductive, and the single table is paid for at the
first serious question. An `Investment` has a value, a currency and an
acquisition date; a `Habit` has a frequency and a streak; a `Book` has an author
and a page count. In one table, none of this can be `NOT NULL`, nothing can have
a `CHECK`, nothing can have a foreign key, and no index serves two questions. The
Protel standard is explicit: *"use DB constraints rather than application
pre-checks alone"* — with 19 types in one table, there isn't a single constraint
that can be written.

And the question ATLAS exists to answer — *"how much did I spend on books this
year?"* — goes from a `SUM` over a typed column to
`(metadata->>'amount')::numeric` over rows filtered by an enum, with no useful
index and no guarantee the field exists.

**What stays from the idea.** The common core is real, and it is what makes it
possible to relate domains: every entity has an id, an owner, a type and a
history, which is why a graph edge can link a book to a project without knowing
what they are. The mistake is not having a core — it is having nothing else.

**Cost.** More migrations: each new domain brings its table. It is visible work,
unlike the cost of the single table, which only shows up when the data is already
there.

**Revisit when.** For truly free-form fields of a specific domain, `jsonb` in
that table solves it. It is no reason to go back.

---

## ADR-006 · Deterministic computation outside the LLM

**Context.** Principle 10 of the brain dump: *"Independence from the LLM:
generative intelligence must not be responsible for deterministic
calculations."* And, about the finance module: *"The intelligence must not
invent financial data."*

**Decision.** Each domain has a pure engine, in TypeScript, tested, with no
network and no LLM. The LLM interprets the request, picks the engine, passes
parameters and explains the result. It never produces the number.

**Why.** It is already proven in this repository. `shared/finance/` is exactly
that: 99 tests that check the projection against the original spreadsheet, cell
by cell. A question like *"what if the rent goes up to €800?"* has a right
answer, and it comes out of `runCashflow`, not out of a model. The LLM translates
the question into a call and the result into a sentence.

This solves inference cost, reproducibility — the same question gives the same
number — and auditability at once: there is a test that proves the arithmetic is
right.

**Cost.** Each domain needs its engine written by hand. It is slower to get
started than sending everything to a model.

**Revisit when.** Never for numbers. For text, classification and extraction, the
LLM is the right tool from day one.

---

## ADR-007 · Local-first, with the model boundary isolated

**Context.** Section 9 of the brain dump, the three phases: free and local →
hybrid → dedicated. *"The architecture must allow swapping the intelligence
engine without rewriting the business modules."*

**Decision.** A `LanguageModel` interface with two operations — complete and
generate embeddings. Implementations: Ollama (local) and HTTP (external API). No
domain module imports a vendor SDK. The router picks the implementation per task.

**Why.** It is the only part of the system whose technology will really change,
and more than once. Isolating it is one of the few abstractions that pays for
itself up front.

A note on embedding dimensions: switching embedding model invalidates every
stored vector. The column fixes the dimension, so the change is a migration with
reindexing, not an environment variable swap. Record the model that generated
each vector, from the first row.

**Cost.** A layer of indirection that, at the start, has a single implementation.

**Revisit when.** Don't. But resist widening the interface: two operations are
enough, and each new operation is a new tie to the vendor that inspired it.

---

## ADR-008 · No Git Flow and no coverage target

**Context.** The PRD prescribes Git Flow with five branch types and *"a minimum
of 80%"* test coverage.

**Decision.** A main branch plus feature branches. Conventional Commits, yes. No
numeric coverage target: the standard is SDD → TDD with Red and Green proven.

**Why.** Git Flow solves versioned releases with several versions in production
at the same time. None of that exists here. Five branch types for one developer
is ceremony with no function.

The coverage target is worse than useless: 80% is reachable by writing tests that
call functions without asserting anything about the result, and those tests
become part of the maintenance cost with nothing in return. What the Protel
standard asks for is different and harder to fake — proving that the test fails
for the right reason before the implementation exists. A test like that covers
fewer lines and catches more defects.

**Cost.** No metric on a dashboard. Test quality depends on review, not on a
number.

**Revisit when.** There is a team and it becomes necessary to catch new code with
no test at all. Even then, measure coverage **of the diff**, not of the total.

## ADR-009 · The lobby is the interface, not a theme

**Decision.** The ATLAS interface is a livable 2.5D space — a three.js scene with
sprites as lit planes — and each domain is a place inside it. The current client,
with a navigation bar and eleven pages, is replaced. Reference:
[lofi-lobby](https://github.com/YudiG12/lofi-lobby).

The panels don't disappear: they are glass over the scene, opened at a hotspot,
like the reference's mural and vegetable garden. "Everything inside the world"
means **no pages**, not no panels.

The detail is in [`lobby.md`](lobby.md).

**Why.** ATLAS exists so that context accumulates over years, and that only
happens if the person comes back. A control panel is not a place one comes back
to. This project's own navigation bar already proved the limit: with eleven items
it overflowed its container, and the author described the flow as "extremely
confusing and counter-intuitive". Adding memory and the graph as two more tabs
would repeat the mistake with more pieces.

A space scales differently: a new domain is a new place, and the person learns
where it is instead of searching a list.

**Cost.** It is the highest cost in this project so far, and it is worth saying
in numbers: eleven pages and the navigation thrown away, and a whole interface
still to write. Nothing in `shared/` or `api/` is touched — the ~250 engine tests
and the five API slices survive intact — but the client starts over.

There is a less obvious cost: **a 3D world does not show an exact number well.**
A 66-month table with aligned numbers is the right way to read November, and it
is exactly what geometry doesn't do. The objection was raised before the decision
and the decision was made with it in view. The answer is written in `lobby.md`:
the shelf shows the shape, the merchant says the number, the ledger has the
table. If that division doesn't work in practice, this is where to come back.

**Revisit when.** L2 is standing and it is possible to judge with the space in
front of us instead of on paper: if reading the plan at a glance on the shelf is
not better than reading today's table, the space is costing without paying.
