# Shared conventions

Project conventions for repositories that use this profile. The project's own
AGENTS.md or CLAUDE.md wins where it says something different. Record the
choice in the project when you depart from a default here.

## Branches and flow

Default for new repositories, unless the project documents another flow:

```text
feature branch -> PR to main -> CI on the PR -> merge
-> build an immutable artifact -> validate in stage/preview -> deploy that artifact
```

- No direct pushes to protected branches. A hotfix still goes through a PR.
- Branch names: `<issue>-<slug>` (e.g. `123-finance-filters`); commits in the
  imperative, referencing the issue when there is one.
- Projects that need a long-lived `stage` or `production` branch document it
  in AGENTS.md; do not mix two branch conventions inside one repository.

## Source of truth and contracts (non-negotiable)

- The approved backend (REST API + database schema) is the source of truth.
- A client never invents an endpoint, a contract or a field, and never changes
  a schema to accommodate the UI.
- If an endpoint, schema or rule is missing: document the gap, open a backend
  issue, and block the UI or use a mock **explicitly labelled as a mock**.
  Never ship a fake endpoint.
- Divergence between UI, API and DB becomes a documented gap, not silent code.

## Documentation is part of the deliverable

Important folders get a `<folder>.md`; important complex files get a short
paired `.md`.

```md
# <Folder>
## Responsibility
## May contain
## Must not contain
## Patterns
## Flow
```

README contains: objective, problem, users, stack, architecture, how to run,
environments, auth, modules and flows, endpoints, data dictionary, scripts,
tests, deploy/CI, issue and repository links, known gaps.

`docs/endpoints.md` columns: Domain, Method, Endpoint, Client service, Query
params, Payload, Response, Auth/role, Status codes, Issue.

`docs/data-dictionary.md` columns: Entity, UI field, API field, DB field, Type,
Source, Required, Validation, Notes.

## Test-first loop

```text
1. Define behaviour.     5. Run until green.
2. Write the test.       6. Update docs.
3. Confirm it fails.     7. Validate the critical flow.
4. Implement the minimum. 8. Update the issue.
```

Minimum gates before stage: `tsc --noEmit`, lint and tests pass, schemas
reviewed, at least one critical flow covered. For this profile follow the SDD
and Red/Green procedure and require isolated Docker PostgreSQL for DB
integration both locally and in CI. A host database is not equivalent.

## Secrets and safety

- Never commit `.env`, tokens, `*.pem`, database dumps (`*.sql` / `*.dump`),
  `*.sqlite`, `venv/`, `uploads/`, build artefacts or logs.
- Versioned schema migrations are source code, not dumps; commit them.
- No secret in the client bundle (`VITE_*`, `EXPO_PUBLIC_*`). Tokens never in
  query strings or in a committed `.env`.
- Production uses HTTPS and a real domain.

## Prototype to production gate

A tRPC prototype is never promoted silently. Promotion requires a recorded
decision in `docs/validation-result.md` (validate, adjust or discard) with the
named approver, then a REST migration plan (`docs/endpoints.md` and the final
`docs/data-dictionary.md`), backend issues, the REST implementation and the
client moved off tRPC.

## Common anti-patterns

- Building a whole system without per-stage validation.
- Creating a fake endpoint in the client.
- Business rules in a component or screen.
- A DB query in a controller, or `req` / `res` in a service.
- `any` to escape a contract.
- A screen or list without loading, empty and error states.
- Committing secrets or dumps.
- Skipping a test because it "looks simple".
