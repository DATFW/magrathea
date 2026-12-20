# Architecture, SOLID and documentation

## Start with a modular service

Default to one deployable API, with bounded domains and a separately startable
worker when jobs need independent scaling or shutdown. Organize by module when
flat folders become hard to navigate. Do not split processes or databases
without a real deployment, reliability, scaling or ownership need.

```text
src/
  app.ts                     # composition and Express wiring; no listen()
  server.ts                  # start/stop HTTP process
  worker.ts                  # start/stop jobs when required
  modules/<domain>/
    <domain>.routes.ts
    <domain>.controller.ts
    <domain>.schemas.ts
    <domain>.service.ts
    <domain>.repository.ts    # persistence when needed
    <domain>-response.dto.ts
    <domain>.md
  config/ db/ errors/ logging/ middlewares/
  queues/                    # only if jobs are required
tests/
docs/openapi.yaml
```

Match the target's established names when adopting this profile. The tree
shows responsibilities, not empty folders or boilerplate to create.

| Boundary | Responsibility |
| --- | --- |
| Routes and middleware | Method/path, request context, auth and transport limits; apply upload middleware only when needed |
| Controller | Validate consumed body/params/query, extract a typed actor/input, call the service, map DTO and status; no SQL, SMTP, queue clients or business decisions |
| Service | Business policy, ownership, transaction and side-effect orchestration; typed values and domain results; no Express, multipart types, response serialization or driver-specific client calls for external effects |
| Persistence | Explicit Drizzle queries, scoped predicates, projections, constraints and transaction-aware operations. Plain repository functions suffice; keep test integration against real PostgreSQL |
| Adapter / worker | Redis, BullMQ, SMTP, storage, process lifecycle and external APIs; validate external inputs at the boundary |
| Response DTO | Pure projection to a documented public shape; no I/O, SQL or permission decisions |

Inject concrete dependencies with a factory or ordinary constructor at the
composition boundary when useful. Add a narrow port for independently changing
providers, a genuine test seam, or another explicit reason. Do not add generic
CRUD bases, repositories that simply mirror every ORM method, a DI container,
event bus, CQRS or microservices by default.

**SRP:** one reason to change. Keep SQL, HTTP transport and policy in their own
places. Split a bloated service by cohesive domain responsibility or workflow,
not by arbitrary file length. A cohesive posts service with named methods is
the default; a single workflow coordinating a transaction, multi-step effects
and compensation can warrant a focused use case. Record the reason and test the
behavior. Do not require classes or `.execute()` for simple operations.

**OCP:** stable policy may accept a new delivery adapter without edits to
unrelated HTTP/business code. Introduce that extension seam when the boundary
changes independently. Prefer a direct implementation over speculative
strategies or inheritance. Review for both needless layers and mixed
responsibilities. Use explicit return types at public boundaries; choose
descriptive names and straightforward branches over terse chaining.

**LSP (substitution)** — every adapter honoring the same contract must
preserve input constraints, ordering, absence, errors and side effects. If a
repository promises a missing record returns null, another implementation
cannot throw for that case. Run shared examples against both.

**ISP (interface segregation)** — give a list query only its read operations.
A reporting adapter should never have to implement a delete method that
throws because it cannot write.

**DIP (dependency inversion)** — let the domain depend on the capability it
uses, such as a function that schedules a notification. Wire the BullMQ
adapter at composition time. A function parameter can be sufficient.

## Readability and folder ownership

Follow a request through a domain folder. For example, an invoice controller
reads validated input, the invoice service decides whether a payment is
allowed, a repository applies the scoped transaction and a response DTO
selects public fields. The HTTP handler owns error translation. Keep tests
close to the behavior they protect and explain the boundaries in invoices.md.

Prefer a named intermediate result or explicit loop over nested comprehensions,
nested ternaries and chained callbacks that combine policy with mutation.
Use a single map for a simple projection. Preserve order, duplicate handling,
early exits and concurrency when rewriting. In particular, replacing concurrent
promises with a sequential loop changes behavior. Explain that choice and test it.
Do not add helper layers just to shorten a function.

## Database and consistency

Use the existing schema and migrations as the persistence contract. Document
keys, indexes, ownership, constraints, transaction scope and concurrency risks.
Keep multi-row invariants transactional and use DB constraints rather than
application pre-checks alone. Map known violations narrowly (e.g. a named
unique constraint); keep unknown failures internal. Read and write queries
must use the correct owner or tenant predicate where applicable. Do not
repurpose DTOs as insert/update payloads or pass raw request objects to Drizzle.

Plan migrations for real data: expand/backfill/validate/contract if necessary,
with rollback or restoration and stage evidence. Never edit a migration already
deployed or delete legacy data to make a constraint pass. Avoid N+1 reads,
unbounded lists or missing ordering; choose pagination and indexes based on
the contract and query path.

## Required documentation

- `README.md`: purpose, high-level architecture PNG, run/build/test commands,
  environment setup, dependencies, auth summary, OpenAPI and relevant links.
- Root `ARCHITECTURE.md`: detailed system map, responsibilities, key flows and
  repository map. See the visual standard below.
- `docs/brief.md` and feature specs: acceptance criteria, decisions and scope.
  `docs/architecture.md`: boundary diagram, transaction/effect edges and rationale.
- `docs/openapi.yaml`: versioned HTTP contract; `docs/endpoints.md` indexes it
  rather than maintaining a conflicting copy. `docs/data-dictionary.md` maps
  public fields to domain/DB sources, types, validation, sensitivity and ownership.
- `docs/testing.md`: exact Docker commands, lifecycle, isolation and test
  evidence. `docs/release.md` and relevant auth/logging/queue
  runbooks: environment, migration, troubleshooting and rollback notes.
- Important folders get a context `.md` with ownership, allowed dependencies,
  entry points, constraints and test paths. Pair important complex files with a
  short `.md` when their contract or workflow needs more space; avoid empty or
  repeated per-file text. Update docs when the behavior changes.

Comment why a guard, security decision, transaction boundary, timeout,
idempotency key or compatibility constraint exists. Avoid narration of obvious
syntax and outdated commented-out code. Code and project docs use English per
team conventions; product messages follow the approved language and API contract.

## Visual standard for README and architecture

- Open `README.md` with the approved project mark when available, a short
  description and a centered high-level PNG. In its Architecture section, show
  the detailed overview and numbered flows and link to `ARCHITECTURE.md`.
- Open `ARCHITECTURE.md` with the detailed system-map PNG. Follow with a compact
  table of responsibilities, implementation and code or decision links. Use one
  centered PNG per numbered flow, then a short repository map.
- Use local PNGs in `docs/architecture/`, with numbered files in
  `docs/architecture/flows/`. Reuse the same overview and flow PNGs in both
  documents. Use relative paths, descriptive alt text and a display width that
  keeps labels legible on GitHub.
- Use a light background, compact cards, simple icons, short labels and labeled
  arrows. Mark boundaries where they explain the system. Keep diagram text
  short, check the exported images and verify the flows against the code.
  Keep implementation detail and planned work in the linked technical docs.

Follow the [reference README](https://github.com/YudiG12/second-brain-mcp/blob/main/README.md)
and [reference architecture](https://github.com/YudiG12/second-brain-mcp/blob/main/ARCHITECTURE.md)
for layout.
