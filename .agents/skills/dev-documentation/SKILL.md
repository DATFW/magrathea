---
name: dev-documentation
description: >-
  Maintain project documentation alongside changes. Use for README, folder guides, architecture, runbooks, error contracts, technical documentation or drift checks. For historical rationale use dev-knowledge.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# Project documentation

Start from the requested change, project conventions and existing document index. Compare the current implementation, schemas, tests and approved contracts with the affected passages. For an audit, report drift with paths and the correction needed. For edits, update the authoritative page in place and link to it from related pages. Keep repository documentation in the project's documented language.

## Choose the destination

- Entry point or local setup — README with prerequisites, tested commands, expected output and troubleshooting. Verify commands against scripts before documenting them. Identify any steps you could not run.
- Module boundary — update the folder's named Markdown file. Describe its purpose, entry points, responsibilities, dependencies, invariants, failure behavior and where tests live. Follow paired documentation rules for important files. Reference symbols instead of duplicating function bodies.
- Architecture — trace one real path through folders from input to outcome and failure handling. Explain where validation, authorization, domain policy, storage and error translation occur.
- API — keep OpenAPI, endpoint tables, data dictionary and error examples consistent with the approved profile. Distinguish invalid inputs, access failures, missing resources, conflicts and unexpected errors. Include stable codes, safe messages and client recovery when defined. Use synthetic values.
- Operational change — update the runbook with symptoms, diagnostic evidence, reversible actions, stop conditions and verification. Include environment and version boundaries. Never include secret values.

## Check the result

Check links, paths, command names and examples against the candidate revision. Reconcile conflicting information with the owner of the source of truth or mark it unresolved. Report changed pages, evidence and remaining gaps. Keep decision history in dev-knowledge and transient state in dev-handover.
