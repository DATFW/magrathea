# ATLAS — architecture and standards

> **Archive.** These are the original design docs, written when the project was
> called ATLAS, translated from Portuguese. The current docs are in
> [`docs/magrathea/`](../magrathea/README.md).

This financial application is the **first module of ATLAS**, not a standalone
project. These documents set the architecture, the stack and the code standards
that hold for the whole system.

**Start here:** [`braindump.md`](braindump.md) says what it is and why;
[`sdd.md`](sdd.md) says what was built and how the work is done. Both are short,
and together they are enough for a new member to start.

| Document | What it sets |
| --- | --- |
| [`braindump.md`](braindump.md) | the intent, the four principles the code enforces, and what is not built |
| [`sdd.md`](sdd.md) | the system spec: actors, data, contract, failure guarantees, scenarios |
| [`decisions.md`](decisions.md) | the decisions that define the project, with the reason and cost of each |
| [`architecture.md`](architecture.md) | folder structure, boundaries, data model, cognitive layer, simulation |
| [`stack.md`](stack.md) | pinned versions, and what was left out and why |
| [`conventions.md`](conventions.md) | names, imports, errors, logs, tests, commits |
| [`lobby.md`](lobby.md) | the interface: the lobby as the shape of the application, the places, the phases |
| [`dados-pessoais.md`](dados-pessoais.md) | what is real data, and what has to go before the shared repository |

## The sources, and what each is worth

| Source | Authority | Use |
| --- | --- | --- |
| [**Brain dump**](braindump.md) | the author's intent | source of truth for architecture and principles |
| **Protel standard** `scalable-node-rest` | mandatory | structure, contract, auth, SDD/TDD, Docker gate |
| **Final PRD** (PDF) | product vision | domain model, UX, World Engine, agents |
| **Prototype** (zip) | reference | shows what to try and what to avoid |

The PRD diverges from the brain dump on everything that decides infrastructure:
it asks for microservices, Kubernetes, Neo4j, MongoDB, Pinecone and Kafka — for
one user. The brain dump says the opposite, with an explicit reason. Where they
diverge, the brain dump wins, and the divergence is recorded in `decisions.md`.

## The summary, in nine lines

1. A modular monolith, not microservices.
2. One database: PostgreSQL with pgvector.
3. REST with OpenAPI 3.1, not tRPC.
4. Opaque Bearer sessions, not JWT.
5. Per-domain tables over a common core, not a generic object.
6. Computation is deterministic and tested; the LLM interprets and explains.
7. Local-first, with the model boundary isolated behind two operations.
8. SDD → TDD with Red proven, and real PostgreSQL in Docker at the gate.
9. The interface is a livable lobby, not a control panel.

## Where the project is today

**Done and verified (458 tests, no external dependencies):**

- Pure finance engine in `shared/finance/` — 66-month projection, strategies,
  loans, scenarios, decision wizard and sensitivity surface.
- API in `api/` in the standard's structure: composition without `listen()`,
  four-argument error handler, Pino with redaction, valid OpenAPI 3.1.
- **Authentication**: opaque Bearer sessions, a SHA-256 digest instead of the
  token, bcrypt at cost 10, password limit in bytes. `resolveActor` is gone — and
  no SQL changed, which was the test that ownership was set up right from the
  start.
- Events module, now protected by a real session.
- **Entities and relations core**: the graph inside Postgres. `entities` and
  `relations`, recursive traversal with a depth limit, and path composition in a
  pure engine — `shared/graph/chains.ts`, 25 tests without a database, because
  the cycle rule and the product of weights are exactly the parts where a mistake
  doesn't raise an error, it gives a wrong answer that looks fine.
- **The fold of the log**: `shared/finance/fold.ts` turns events into the plan
  state and the state into events. The second direction is the `localStorage`
  migration, and the property that makes it safe — `state → events → fold →
  state` — can be checked without a database. `GET /plan/state` serves the folded
  state; writes still come in only through `POST /events`.
- The event vocabulary went from 5 to 11 types. The migration showed that the
  client kept five things no event could express, and migrating like that lost
  them silently.
- **Vector memory**: `documents` and `chunks` with `pgvector`, chunking in a pure
  engine, ingestion in a transaction with the model call outside it, and
  similarity search filtered by the model that generated the vectors — the
  `model` column is a predicate, not a note.
- **The model boundary** (ADR-007): the `LanguageModel` interface with two
  operations, the Ollama adapter, and the guard that checks the count and the
  dimension before pairing a vector with a chunk. The adapter sends one text per
  request: with the vectors in another order nothing fails, search answers with
  confidence, and embeddings are immutable.
- **Hybrid recall**: `GET /memory/recall` answers the question the system was
  built for — "the book I read in March led to what?". Vector search finds the
  way in, the graph says where it went, and the ranking is
  `similarity × strength × 0.7^hops`. The 0.7 is a named calibration with two
  tests pinning it.
- React client with the month-by-month simulator and the decision wizard, still
  with the plan in `localStorage` — switching to the API waits for the gate to be
  able to prove the endpoint.

**Written but never run:**

- `auth.int.spec.ts`, `events.int.spec.ts` and `entities.int.spec.ts`. The
  integration gate is blocked — Docker Desktop can't reach its own VM
  (`no route to host` for 192.168.65.7:2375). Detail in `api/docs/testing.md`.
  The three modules are **not** ready for an application stage.

**Next, in order:**

1. Run the integration gate as soon as Docker is back. There are five suites,
   and the memory one also needs a running Ollama to be exercised against a real
   model — the tests use a deterministic model.
2. Switch `PlanContext` from `localStorage` to the API — the missing piece is the
   client, and it only makes sense after the gate proves `GET /plan/state`.
3. **The lobby** (ADR-009): the whole client becomes a livable space and the
   eleven pages disappear. Five phases in [`lobby.md`](lobby.md), none of them
   dependent on Docker.
4. MCP server: the door through which an external interface talks to the second
   brain. It is also the first caller of `complete`, which has existed since the
   memory slice and doesn't interpret anything yet.
