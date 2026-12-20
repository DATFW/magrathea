---
name: dev-aws-review
description: >-
  Review a workload explicitly targeting AWS, including deployment configuration, AWS cost exposure, IAM boundaries and recovery. Use for revisão AWS, infraestrutura AWS or AWS readiness. Skip unrelated local work and other providers.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# AWS workload review

Identify the workload, environment, expected AWS account or alias, region and role from the project's sources. For a repository-only request stay offline. For authorized live inspection verify the active identity and region before scoped reads. If they differ, stop live work, report the mismatch and continue with static evidence. Never request keys in chat or expose credential values.

## Review only relevant services

Trace the request or job from entry point to data and downstream effects. Compare intended infrastructure, deployed revision and observed behavior separately. Note the evidence source, timestamp, region and gaps for each finding.

| Area | Inspect when applicable |
| --- | --- |
| Identity and data | Separate runtime and deployment roles. Compare allowed actions, resources and trust conditions with the actual call path. Check secret references, encryption, key access and log redaction. |
| Network | Trace load balancer to workload and data stores. Check security group sources, egress needs and restricted operator access. Verify intended public endpoints explicitly. |
| Compute | Compare deployed image digest, function alias or task revision with the candidate. Check timeouts, health checks, concurrency limits, retries and rollback behavior. |
| Persistence | Check storage growth, retention, deletion behavior, backups and isolated restore evidence. Verify schema compatibility during rollout. |
| Async | Check queue age, failure routing, worker saturation, retry bounds and duplicate effects. Preserve the selected queue technology and delivery contract. |
| Cost | Identify cost drivers such as idle capacity, data transfer, NAT, log ingestion and storage. Use measured volumes and current regional rates for estimates. Report missing inputs instead of inventing a monthly total. |

When available, use aws-investigation for deployed evidence and aws-observability for telemetry. Use aws-well-architected-review for a requested formal assessment. Confirm changing service limits, support and pricing in current AWS sources when needed. A targeted review cannot certify a full framework assessment.

Prioritize findings by impact and evidence. Give the smallest correction, validation and rollback for each material finding. Separate verified configuration, unverified runtime behavior and proposed changes. Default to read-only. Creating resources, changing IAM, deploying, enabling paid monitoring or switching environments requires explicit scope. Never use an incident as implicit permission to mutate AWS.
