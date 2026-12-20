---
name: dev-observability
description: >-
  Design, implement or verify logs, metrics, traces, SLOs, dashboards and actionable alerts. Use for observabilidade, monitorización, instrumentation or production signals. For ongoing user impact start with dev-incident.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# Service observability

Select the critical user journey and its failure symptom. Establish service, environment, version, observation window and existing telemetry. Reuse the current backend. For AWS evaluate the actual telemetry sources with aws-observability when available. Keep a design request read-only.

## Trace a useful signal

- Follow a synthetic request from client to API, storage and worker when present. Carry a trusted correlation identifier through logs and traces. Use route templates, bounded outcome classes and service names as metric dimensions. Keep request IDs, user IDs and raw paths out of metric labels.
- For scalable-node-rest follow its operations reference for Pino and pino-http. Capture one completion and one authoritative unexpected error event. Log duration, outcome and safe correlation fields. Test redaction with a fake sentinel on success and failure. Exclude credentials, bodies, raw URLs, personal data and queue payloads.
- Measure traffic, failure rate, tail latency and saturation for the relevant component. For jobs split enqueue success, oldest pending age, retries, terminal failures and completed effects. A successful HTTP response alone cannot establish worker delivery. For mobile or edge identify telemetry gaps during disconnection.
- Define the service indicator as good eligible events divided by all eligible events over a stated window. Specify exclusions, units, sample count and data freshness. Zero eligible events or missing telemetry yields unknown coverage. Do not silently interpret it as full availability. Label suggested targets separately from approved objectives.

## Make the alert actionable

For each alert give the user impact, signal, aggregation, comparison, duration, minimum volume, missing-data behavior, recovery criterion, owner and runbook. Derive thresholds from a stated objective or baseline. If unavailable, propose a calibration test. Treat high-cardinality labels, excessive retention and broad log queries as cost risks.

For authorized implementation use the project's instrumentation and IaC conventions. Validate a normal path, a controlled failure and recovery in an isolated target. Verify correlation across boundaries and redaction, check alert behavior with no data, and distinguish a simulated alarm from delivered notification. Do not send live notifications or enable paid services during a design or review.

Return a signal map, evidence of what was tested, unknown coverage and the next check. If active impact is observed, provide the time window and evidence to dev-incident.
