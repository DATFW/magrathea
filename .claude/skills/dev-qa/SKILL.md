---
name: dev-qa
description: >-
  Validate changes against acceptance criteria, regressions and critical flows for web or mobile REST and tRPC prototypes. Use for QA, testes funcionais, pruebas or stage validation. A QA verdict does not deploy.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# Verify a change

Identify the candidate revision, any local changes, environment and acceptance criteria. Reuse project conventions and existing contract findings. For a test-plan request provide cases only. For execution use an approved test environment and synthetic fixtures. Inspect project scripts before running them. Avoid production mutations.

## Select evidence by risk

Map each criterion to a setup, action, expected result and observable evidence. Include the original failure for a fix. Focus on changed behavior and adjacent paths that share its state. Check actual outcomes including persistence after refresh where relevant.

- **All projects** — run the repository's typecheck, lint, focused tests and relevant suite. Review affected schemas and verify at least one critical journey before recommending stage. Record commands, failures and skipped checks. Preserve the first failure if a retry passes.
- **REST** — verify the agreed request and response, allowed and denied roles, missing or null fields and error recovery where relevant. A mocked pass alone cannot verify a live integration.
- **Scalable Node REST** — apply scalable-node-rest and its delivery reference. Check Red and Green evidence, build, OpenAPI 3.1 versus DTO and error assertions, permitted and denied paths, Pino redaction and correlation. Require isolated Docker PostgreSQL locally and in CI with verified test-only migration target. A host DB, mock or SQLite cannot satisfy this. When BullMQ behavior changes, verify enqueue through worker outcome using isolated Docker Redis. Check restricted Bull Board for operated queues. Mark unavailable required infrastructure as blocked and withhold stage readiness. Never provision queues solely for QA.
- **tRPC prototype** — check Zod rejection, typed procedure results, empty, slow and controlled failure fixtures. Record user validation separately from automated checks and compare observations with the hypothesis. Technical success alone cannot approve migration.
- **Web** — exercise the affected journey in a browser using Playwright when available. Check keyboard navigation, narrow layouts and async states as applicable.
- **Mobile** — use the available simulator or device, naming platform and build. Exercise relevant back navigation, permissions, offline retry or background resume. A browser screenshot cannot verify native behavior.

## Regression checks for structural changes

When expanding a comprehension or moving logic between folders, compare behavior for empty inputs, zero, null, ordering, duplicates and early exits where applicable. Check the number and order of writes. Test interchangeable adapters against shared behavior including failures. For changed error paths verify stable public codes, safe messages, correlation, cleanup and absence of partial success. On clients confirm failure, empty results and recovery are distinct.

## Return a verdict

For each criterion give expected versus actual, evidence and pass, fail or unverified. A confirmed failure takes precedence over missing checks. Otherwise any required check without evidence leaves the result unverified. Only mark the requested scope passed when all required checks are supported on the candidate. Keep prototype validation, stage readiness and release approval distinct.

Report reproducible failures with minimal steps, impact and the next useful check. Redact private data. Update docs/testing.md or the prototype validation record when documentation changes are requested. Never claim a test ran based on the presence of a test file.

## Team edition

Verify the integrated revision, not each task branch in isolation, before any readiness verdict. The verifier should not be the author of the change under test. Record the revision, which tasks it contains and which checks ran on it. A pass reported by another agent counts only if it names the same revision and its evidence is reproducible.
