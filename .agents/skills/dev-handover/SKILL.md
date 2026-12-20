---
name: dev-handover
description: >-
  Prepare a engineering handover when pausing a project, transferring work between people or agents, or resuming from an existing handoff. Use for passagem de contexto or relevo técnico.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# Engineering handover

Anchor the handover in the current repository, branch, revision and environment when available. Check working tree status and distinguish committed, local and remote changes. Preserve unrelated work. If the task is research, use dated source documents and experiments as anchors.

Link to the current module guide and relevant decisions. Use dev-knowledge for durable rationale and dev-documentation for changed instructions. Keep a checkpoint small enough to resume without the original chat. Include the failing case, exact test command, expected result and evidence still needed when passing on a defect.

On resume, compare the previous snapshot with current files, CI and issue status before relying on it. If the commit changed, identify affected checks before reusing a result. If local changes diverge, preserve them and name the discrepancy. Flag stale instructions and identify changes since the snapshot. Continue execution only within the requested scope.

Write a compact note in the requested language, following the project's documentation language for files.

- **Goal and current state** — what works, where it works and what remains uncertain.
- **Decisions** — rationale, rejected alternatives that matter and links to durable records.
- **Evidence** — paths, issue and PR links, revision tested, results and checks still missing. Distinguish observations from claims.
- **Next action** — the first reproducible step, expected result and the decision or dependency that could block it.

Remove credentials, personal data and private payloads. Link to approved secure locations when needed. Keep project facts in the project documentation. Follow the project's own document conventions.

Return the note in chat by default. Write a file or update the issue tracker only within explicit scope. Never mark pending work complete to simplify the handover.

## Team edition

The reader may be another person or another agent with no access to your session. Add to the note: task id from the board, branch and head commit, owned paths you touched, checks run with results and checks not run. Update your row in `docs/agents/STATUS.md` when writing is in scope. When receiving, verify the commit exists and rerun the focused check before building on it. Another agent's summary is a claim, not proof.
