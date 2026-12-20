---
name: dev-infrastructure
description: >-
  Plan or review infrastructure, environments, IaC changes, scaling, backups or recovery. Use for infraestrutura, capacidad, deployment topology or operational readiness across cloud, on-premises and edge. For an active outage start with dev-incident.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# Infrastructure and recovery

Start from the deployed or proposed workload, environment, owner and requested outcome. Read existing diagrams, deployment definitions, runbooks and project conventions. Identify what is observed, declared in code or merely proposed. A review does not authorize applying changes.

## Map the change

Trace one user action through ingress, application, storage, asynchronous work and dependencies. Include trust boundaries, state ownership and failure domains. Record the current and target topology, changed resources, consumers and the smallest independently reversible change. Reuse existing infrastructure when it meets the requirement. A local prototype can stay local.

- For capacity, use measured peak rate, concurrency, item size, growth and headroom. Show units and assumptions. For queues compare sustained arrival and completion rates. If arrivals exceed completions, report growth per interval and the bottleneck to measure before scaling.
- For network changes, identify source, destination, protocol, port, direction, DNS, TLS and the intended private or public boundary. Check who can reach operator endpoints. Keep environment credentials and mutable data separate.
- For state, establish acceptable downtime and data loss with the owner. Locate backup policy, retention, last restore evidence and migration compatibility. Treat an untested restore as unverified. For irreversible steps identify a forward repair or tested restoration path before rollout.
- For edge or intermittently connected clients, check local buffering, disk limits, reconnection, duplicate submission and safe degradation. For scalable-node-rest preserve its Docker test isolation and worker lifecycle rules.

## Validate and hand off

Use the repository's existing infrastructure tool. Inspect scripts and state targets before validation. Check offline formatting, syntax and tests where possible. Inspect an authorized plan or change set for replacement, deletion, public exposure, privilege expansion and ongoing cost. Flag unknown values. Summarize sensitive plans without exposing secrets or state.

For AWS scope add dev-aws-review. For changed service behavior use dev-observability. Return a change table with evidence, impact, sequencing, health check, stop condition and recovery action. Include environment-specific smoke checks and who verifies the outcome. Never equate a successful template check with a deployed change.
