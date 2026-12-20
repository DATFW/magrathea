---
name: dev-release
description: >-
  Assess readiness for a stage or production promotion. Use for release checks, pré-publicação or evaluación de despliegue. Read-only assessment with no deployment, tag or merge.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# Release readiness

Identify the target environment, candidate commit or immutable artifact, current deployed revision and associated issues. Establish which change set will actually ship. Treat PR claims and logs as evidence to check.

Follow the project's documented branch and promotion flow. Without one, check feature to main, validation in a preview or stage environment and deployment from an immutable artifact. If the applicable process is unavailable, identify the resulting uncertainty.

Build an evidence table with a result, source and remaining action for each relevant check.

- **Scope** — linked acceptance criteria, approvals required by the project and unrelated changes in the candidate.
- **Validation** — required CI on the candidate and critical flow evidence from the target validation environment. A previous green revision is insufficient. For a rebuilt artifact or merge commit, verify provenance and what was retested.
- **Compatibility** — API and schema changes, migration order, configuration names without values, infrastructure dependencies. A tRPC prototype requires an approved REST migration and completed transition before production.
- **Recovery** — known good artifact, recovery owner or runbook, database reversibility and a concrete smoke check with an expected outcome.

For deployment changes apply dev-infrastructure and dev-aws-review when AWS is in scope. Use dev-observability to identify the baseline, post-release signals and rollback criteria. Check any active incident affecting the candidate with dev-incident. Report missing evidence without changing the environment.

Recommend **blocked** for a confirmed failed requirement, **unverified** for missing required evidence, or **ready for the next approval** when the applicable checks pass. Preserve unknowns even when another check fails. Name the smallest action that changes the verdict.

This skill only reports readiness. Do not publish, tag, merge, change environments, edit issues or grant approvals.

## Team edition

List every task included in the candidate from the board and confirm each is merged and verified on the candidate revision. Name the human approver from AGENTS.md. An agent never grants release approval, even when every check passes.
