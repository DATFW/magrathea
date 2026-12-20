---
name: scalable-node-rest
description: >-
  Standard for large or growing Node/Express REST APIs. Use for new scalable backends, substantial backend modules, or adoption reviews involving multiple domains, integrations, queues, or long-lived API contracts. Includes architecture, auth, SDD/TDD, Docker database tests, Pino, OpenAPI, and Redis/BullMQ operations.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# Scalable Node REST

This is the primary, standalone backend plan for large and evolving
REST systems, whether clients are web, mobile, or other services. Use it when
a backend has several domains or teams, substantial integrations or background
work, or API contracts that must evolve independently. It also applies when
the requester explicitly selects this profile. A small demo API, a
client-only change and a throwaway tRPC prototype use
their own paths. When adopting in a mature system, map gaps and migrate by
approved slices; preserve existing clients and delivery contracts.

## Read in order

1. Read [shared conventions](references/conventions.md) for project delivery
   and [source decisions](references/source-decisions.md) to distinguish the
   reference-project evidence, profile requirements and project choices.
2. For any implementation, read [architecture and documentation](references/architecture.md),
   [HTTP, errors and auth](references/http-auth.md), and
   [SDD, TDD and Docker tests](references/delivery-testing.md).
   For documentation and release-only work, use the visual PNG standard in
   the architecture reference and the Git version tags in the delivery reference.
3. Read [logging and queues](references/operations.md) for application setup,
   production readiness, or any logging, Redis, queue, worker or dashboard work.
   Its Pino rules apply even when the service has no queues.

This profile contains its own auth rules. Do not import Express 4 conventions,
flat DTOs or all-private routes from small demo APIs into a scalable project.
Client conventions govern clients; this plan governs a scalable backend.
The approved project contract controls existing behavior. Document proposed
breaking changes and obtain the missing contract decision before changing
behavior; never silently reinterpret an existing spec.

## Defaults and requirements

- **Core:** Node.js, strict TypeScript with ESM/NodeNext and explicit relative
  `.js` imports, Express 5, Zod, PostgreSQL and Drizzle with `pg`. Lock and
  document project dependency versions and the supported Node/PostgreSQL
  versions. No framework, version or infrastructure migration by assumption.
- **Structure:** route → middleware → controller → service → persistence or
  integration adapter. Prefer named service functions or a small domain service.
  Reserve a dedicated use case for a genuinely complex workflow and record why.
  No service wrapper around an identical use case. Apply SRP and OCP where
  changes actually vary. Favor explicit code and a small number of boundaries.
- **Contract:** validate every consumed HTTP input with Zod; give the API explicit
  response DTOs and a final Express error handler. OpenAPI 3.1 is the versioned
  HTTP contract for this profile. Align routes, schemas, DTOs, error responses,
  tests and docs in the same change. No invented routes, envelopes or fields.
- **Auth:** classify operations as public, protected or explicitly optional.
  Default for new native credential auth is opaque Bearer sessions with DB
  validation, rotation and bcrypt passwords; protect owner/tenant access in
  service and persistence. Preserve approved external identity systems.
- **Observability:** use Pino and pino-http, structured JSON and request/job
  correlation; redact credentials and avoid logging raw payloads. No
  `console.*` as application logging.
- **Async:** Redis with BullMQ is the standard when a real asynchronous
  requirement exists. Bull Board is required for operated BullMQ queues, with
  restricted access and read-only default where supported. Do not add Redis
  just to satisfy a checklist; record when queues/cache are not applicable.
- **Delivery:** SDD first; then prove the intended **Red**, implement the minimum
  for **Green**, then refactor with tests green. Cover relevant happy and sad
  paths. PostgreSQL integration tests run against a real isolated Docker
  PostgreSQL instance locally **and** in CI. No host database, SQLite, in-memory
  database, mocked ORM or shared app DB counts toward that gate.
- **SOLID and folders:** group related behavior in domain modules. Review
  responsibility, extension, substitution, interface scope and dependency
  direction using the architecture guide. Require a concrete reason for a
  layer. Trace failures to the global handler in the HTTP guide.
- **Readability:** descriptive names, typed inputs, explicit steps, focused
  functions, and comments explaining intent and non-obvious invariants. Write
  context `.md` for important folders and complex files; keep the notes close
  to the code. Avoid needless abstractions, comments repeating syntax, and
  examples copied from the blog without a matching requirement. Expand a
  dense chain into named steps when it makes policy or errors easier to see.

## Engineering defaults

Apply dev-api-contract to the affected OpenAPI boundary, dev-implementation
for requested changes and dev-qa to verify the candidate. Use dev-documentation,
dev-knowledge and dev-handover at the matching steps. This profile governs
backend-specific decisions, including service boundaries and Docker test gates.

## Deliver and review

Identify the approved contract and affected domains, define one vertical slice
at a time, and specify auth, failure behavior, DTO and data changes before
coding. Check OpenAPI and contract tests; run typecheck, lint, build, relevant
unit/integration tests and operational checks. Report actual Red and Green
evidence, Docker services and database used, remaining gaps, and issue/PR
links. If Docker or another required dependency is unavailable, report the
integration gate as blocked; do not substitute another DB or report a pass.
Follow branch and stage rules for application delivery; never create unrelated
issues, environments or deployments merely because this skill was loaded.
