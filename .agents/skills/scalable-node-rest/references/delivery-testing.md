# SDD, TDD and Docker database tests

## Specification-Driven Development (SDD)

For each behavior change, start with an approved spec in the project docs and
the issue's acceptance criteria. Inspect the current contract, code and
migrations; identify incompatible changes instead of filling gaps silently.
Write purpose, actors, scope/non-goals, permissions, input/response DTOs,
status and validation, state/ownership transitions, data and migrations,
effects and failure guarantees. For HTTP, update OpenAPI as part of the
specification. For jobs, define when delivery counts as successful and what
the API does if enqueue or processing fails.

Turn each material rule into a named scenario with initial state, action,
expected observable result and rejected side effects. Link scenario IDs to
tests in the spec or PR. Mark unknowns and ask only when they affect the
contract materially; proceed on independent work. Don't create a new PRD for
a wording-only edit or introduce spec tooling without a need.

## TDD: Red → Green → Refactor

1. Write the smallest meaningful failing test for a specified behavior,
   including relevant happy and sad paths. Use Vitest/Supertest with
   `createApp()` for HTTP; do not boot the server listener or unrelated workers.
2. **Red:** run the focused spec before implementing; demonstrate the behavior
   assertion fails for the intended reason. A missing module, compile error,
   dead Docker dependency or dirty database is not evidence of Red. If a
   behavior already works, record a characterization test instead of
   manufacturing a failure. Keep actual command and reason.
3. **Green:** implement the smallest correct service/adapter change and run
   the same test. Do not weaken the assertion, skip a sad path, or add
   dependencies to bypass a failed test.
4. **Refactor:** clarify names, remove duplication and add rationale comments
   without behavior changes; rerun focused and affected suites, contract
   validation, typecheck/lint/build. Record results and remaining gaps.

Cover status, exact body/DTO, persistence and external effects where relevant.
For rejected mutations prove state and jobs remain unchanged. Unit tests are
useful for pure decisions and for controlled adapter failures. Mocking an
external port in a unit test does not cover a real persistence or queue path.

| Rule | Happy path | Sad/boundary path |
| --- | --- | --- |
| Authentication | Valid login and latest token work | Wrong credentials, malformed/unknown/old token, invalid supplied optional auth |
| Authorization | Owner or permitted actor reads/mutates | Non-owner/no token, missing resource, foreign nested ID; state unchanged |
| Validation/DTO | Valid input, explicit keys/ISO dates | Missing/invalid fields, malformed JSON, sensitive field omitted |
| Persistence | Rows/constraints and intended transactional effects | Known conflict, rollback/no partial writes, absent/foreign owner |
| Global errors | Known errors match contract | Unexpected exception gives generic 500 and sanitized correlated log |
| Jobs | Enqueue to real Redis and observe worker outcome | Ineligible actor/no enqueue, bounded outage behavior, retry/idempotency where relevant |

Choose tests that exercise the behavior changed, rather than requiring every
row for unrelated work.

## Mandatory Docker PostgreSQL integration gate

- Use Docker Compose locally and Docker service containers/Compose in CI.
  Use the project's supported PostgreSQL major with a dedicated test instance
  and volume/project namespace per run or CI shard. Document image, service
  and actual test commands. The runner can be on the host or in a container;
  PostgreSQL itself must be in Docker. Host PostgreSQL is not a fallback.
- Require `NODE_ENV=test` and explicit `DATABASE_URL_TEST`; never fall back to
  app config, stage, prod, or any database URL copied from a live environment.
  Validate the resolved target before connecting/migrating/cleaning: use the
  Docker test service's host/port, dedicated DB name/credentials and test
  namespace. A `_test` suffix alone is not sufficient proof. Refuse ambiguous
  or matching app targets.
- Wait for health/readiness with a bounded timeout. Apply committed migrations
  using a test-specific config or command, with the same resolved test URL as
  the runner; explicitly verify the migration target. Schema push or migrating
  the dev DB does not satisfy the gate. Start clean; never use production dumps.
- Build deterministic fixtures; reset in FK order or use isolated schema/DB
  per worker. Run serially if tests share a database; only parallelize with
  isolation. Close pools and stop workers/queues; clear only owned test data.
  Keep uploads, Redis and Mailpit test namespaces separate. Never run broad
  cleanup against shared environments.
- A queue integration test uses real isolated Docker Redis and a controlled
  worker. A test of a mail processor can use Mailpit when SMTP is in scope;
  run end-to-end queue tests separately when enqueue/consumer behavior changes.
  Wait for outcomes with a deadline, not arbitrary sleeps. No real recipients.

Example sequence for a project with dedicated Compose and test scripts
(adapt the names and include only required dependencies):

```text
docker compose -p <unique-test-project> -f compose.test.yaml up -d --wait --wait-timeout 60
npm run db:test:migrate
npm run test:integration -- tests/posts/update.spec.ts
npm run test:integration
docker compose -p <unique-test-project> -f compose.test.yaml down --volumes
```

Before migration/cleanup, confirm the Compose project and resolved URL belong
to this disposable run. The migration script and test runner must use the
same verified test settings. Use a separate Drizzle test config or a migration
runner with explicit test input, not a default dev migration pointed at an
ambient URL. Make npm scripts portable across team shells; set test mode in
the runner or a cross-platform launcher instead of assuming a POSIX assignment.
[Compose readiness reference](https://docs.docker.com/compose/how-tos/startup-order/).

## Evidence and release gate

Report Red assertion and Green command/result, test scopes, service images,
migration target identity without secrets, and passing checks. Required
release evidence includes clean OpenAPI validation, test DB migration, relevant
Docker integration tests, typecheck, lint, build, and docs. No substitute
database or mocked ORM can be presented as a passing integration run. If
Docker is unavailable, unit/static checks can proceed; mark the affected
integration gate blocked and do not mark the application stage ready.

## Git version tags

Use the exact `v-MAJOR.MINOR.PATCH` format for project versions. The first
version can be `v-0.0.1`. Increment PATCH for compatible fixes, MINOR for
compatible features and MAJOR for breaking changes, according to the project's
release policy. Record the version and the release commit in `docs/release.md`.

Choose the validated commit through the repository's release flow. Confirm
`HEAD` is that commit and that the version tag is unused locally and remotely
before creating it. Treat published version tags as permanent and tag a new
version for corrections.

```bash
git log -1 --oneline
git tag --list v-0.0.1
git ls-remote --tags origin refs/tags/v-0.0.1
git tag v-0.0.1
git rev-list -n 1 v-0.0.1
```

When publishing the version is part of the task, push only that tag and verify
that the remote hash matches the release commit.

```bash
git push origin refs/tags/v-0.0.1
git ls-remote --exit-code --tags origin refs/tags/v-0.0.1
```
