---
name: dev-workflow
description: >-
  Select an engineering workflow when the user asks where to start, which standard applies, or how to coordinate multiple project stages. Use for escolha de fluxo or selección de proceso. Skip isolated tasks with an obvious specialist.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# Select a workflow

Identify the requested outcome, project and scope from the conversation and repository. Read the project's AGENTS.md, CLAUDE.md and README first: project instructions win over this library. Use the user's language. Ask only when different interpretations materially change the work. Choose the smallest applicable set of installed skills and consult their instructions as the work reaches each stage.

| Context | Route |
| --- | --- |
| Outage, degraded service or suspected loss | Start with dev-incident. Preserve evidence and scope. Use the existing runbook. |
| Topology, infrastructure as code, sizing or recovery | Apply dev-infrastructure and use dev-aws-review only for an AWS target. |
| AWS workload review | Apply dev-aws-review in the verified environment. |
| Instrumentation, SLO, dashboard or alert | Apply dev-observability to the affected path. |
| New idea, independent experiment or decision about a pilot | Use dev-labs. A proposal may stay in chat. |
| Growing Node REST API, standalone backend or multi-domain integration | Select scalable-node-rest first unless the project defines another backend profile. It owns backend auth, contract and delivery. Add client guidance only for client work. |
| New web or mobile application | Confirm goal, users, repository and environments, then record the stack choice with dev-knowledge. Production and real integrations require a stable REST contract. Reserve tRPC for bounded prototypes. |
| Clarify scope or assess an issue | Use dev-triage. |
| Verify an API or procedure | Use dev-api-contract. Trace the affected fields before coding. |
| Implement an accepted change | Use dev-implementation. Reuse contract findings and finish with dev-qa. |
| Test a change or evaluate quality before promotion | Use dev-qa. A test plan alone requires no execution. |
| Create or reshape a UI | Use frontend-design if available, respecting the project's design system. For a requested browser check use Playwright on a suitable target. |
| Review proposed code | Use dev-pr-review against the intended base and acceptance criteria. |
| Assess a promotion | Use dev-release for a read-only verdict. |
| Maintain README, module guides, diagrams or runbooks | Use dev-documentation to reconcile the affected source and docs. |
| Explain an architectural choice, capture a decision or recover research | Use dev-knowledge for traceable evidence and superseded decisions. |
| Pause, transfer or resume work | Use dev-handover and verify the current revision. |

For a specific deliverable use its installed specialist, such as PDF for a rendered document. Preserve existing project instructions and name any unavailable dependency that limits verification. Never claim an unavailable skill ran. If the user only wants advice, explain the selected path and stop there. A sequence of skills does not extend authorization.

## Team edition

Several people or agents share this project. Read AGENTS.md and the board it names (a GitHub Project, or `docs/agents/STATUS.md`) before choosing a route. When the request spans more than one independent task, or more than one writer, start with dev-coordination and route each task through the skills above. A single small task by one writer needs no coordination ceremony, but still claims its row on the board.
