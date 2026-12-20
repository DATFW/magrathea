---
name: dev-api-contract
description: >-
  Check REST contracts or tRPC prototype schemas against callers, data definitions and acceptance criteria. Use for contratos de API, field mappings, integration gaps and compatibility before implementation.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# API contract review

Use the project's conventions and the requested change. Keep a contract-only review read-only. When working standalone, identify the surface, transport and consumers from the repository. Never infer a production contract from a mock or from UI labels.

## Trace the affected boundary

Start at one acceptance example. Trace each affected UI action through the service or procedure, validation, response and state update. Record source paths and revisions where known. Distinguish an unavailable source from a confirmed mismatch.

For REST, compare the approved API specification, implementation and database schema where accessible. Check method and path, role and tenant scope, query defaults, request and response types, required versus nullable fields, units, status codes and error shape. For lists verify pagination and empty results. For writes verify duplicate submission behavior. Inspect older consumers before narrowing an enum, removing a field or making input mandatory. A DB column alone does not establish a public field.

For a growing Node API use scalable-node-rest, unless the project's AGENTS.md or CLAUDE.md defines another backend profile. Read its architecture, HTTP/auth, delivery and operations references first. Compare versioned OpenAPI 3.1 operations to Express routes, Zod inputs, explicit response DTOs, error handling and contract tests. Trace public, optional and protected access and the approved owner/tenant response for each operation. Preserve approved identity providers. For jobs document enqueue, failure and delivery semantics.

For a tRPC prototype, trace the router and procedure, Zod input and inferred output to the typed fixture or prototype store. Check malformed input and simulated empty, latency and error cases. Mark simulated behavior. Keep the validation hypothesis separate from production API design.

## Hand off a decision

For each material change report the consumer, expected value, observed contract, evidence, compatibility and smallest test. For example, an optional total may be absent while a nullable total may be present as null. Test both separately when the contract allows both. Zero is a valid amount.

Classify each item as aligned, incompatible or unverified. For a gap, identify the affected behavior, draft a backend question or migration step and keep independent work moving. Never invent a field or silently ship a mock. For authorized changes, update the affected rows in docs/endpoints.md and docs/data-dictionary.md or document prototype assumptions in docs/prototype-scope.md. Pass the agreed boundary and remaining gaps to implementation and QA.
