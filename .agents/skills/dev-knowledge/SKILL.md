---
name: dev-knowledge
description: >-
  Capture or retrieve durable engineering decisions, research evidence, incident lessons and architecture decision records. Use for gestão do conhecimento, ADRs or recovering why a choice was made. Exclude ordinary status summaries.
metadata:
  author: MatSuzart
  version: "1.1.0"
---

# Project knowledge and decisions

Find the project's decision index, research notes, relevant issues and history before adding a record. Use existing conventions. If the project has no structure and a file is requested, use docs/decisions/ for durable decisions and docs/research/ for investigations. Keep reusable procedures in the skills library and product facts in the project.

## Recover a decision

Trace the claim to a dated source, revision and environment. Check newer decisions, implementation and tests for contradictions. Distinguish approved choices from proposals, observations and hypotheses. If rationale is missing, say so. Report current applicability, source links, uncertainty and what evidence would change the conclusion.

## Capture knowledge

For a consequential choice, record the problem and constraints, options considered, chosen approach, trade-offs, status, date, known decision owner, evidence and revisit trigger. Identify affected consumers, failure behavior and migration impact when applicable. Never invent approval. Keep the original record when superseded and link both directions.

For experiments record the question, method, baseline, observed results, limitations and whether the result reproduced. Preserve negative results. For an incident separate the timeline, confirmed causes, contributing factors and preventive actions with verification evidence. Redact personal data and secrets.

For example, choosing a simple loop over a nested pipeline rarely merits an ADR. Choosing where a queue failure changes the success of an HTTP request often does, because it affects clients, retries and data consistency.

When writing is in scope, update the index and link the decision from the relevant project guide. Otherwise return a draft or an evidence-backed answer. Do not copy entire conversations into durable project records.

## Feed the library

Project knowledge stays in the project. A pattern becomes a library candidate only when it held up in a real project and would change how the next project starts: a convention, a check that caught a real defect, a decision repeated in two projects. When you spot one, note it in the project's `docs/decisions/` with the evidence, then draft the library change: the skill and section to edit, the rule in one sentence, a regression scenario for `tests/scenarios.md` and the project link that proves it. Propose it as a PR to the library's `main`; do not edit an installed copy. Product facts, credentials and customer data never move into the library.
