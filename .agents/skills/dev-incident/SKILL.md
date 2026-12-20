---
name: dev-incident
description: >-
  Triage an active or recent incident, outage, failed deployment, latency spike, stuck queue or suspected service degradation. Use for incidentes, indisponibilidade, caída, root-cause analysis or postmortem. Exclude routine feature requests.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# Incident investigation and recovery

Start with a short status line covering affected service, environment, user impact, start time and what is still unknown. Use the project's severity policy when available. Otherwise describe observed scope and urgency without inventing a severity or owner.

## Establish facts before mitigation

1. Record timestamps with timezone, detection source, last known good state, actual deployed revision and changes around onset. Distinguish the incident window from the period in which logs were collected.
2. Bound read-only investigation by service, region and time. Compare an affected request with a successful one. Trace correlation across layers and count distinct affected actions separately from retry attempts. Note missing sources, sampling and coverage. Use existing dashboards and sanitized summaries. For AWS verify account and region using dev-aws-review and use aws-investigation when available.
3. Separate confirmed observations, hypotheses and contradictory evidence. For each plausible cause choose one discriminating check. A recent deployment is a lead. Require evidence before attributing the incident to it.
4. For a growing queue compare arrival, completion, oldest age, errors and dependency health. Distinguish delayed work from loss. Establish whether side effects already happened before considering any replay.

## Control and verify recovery

Recommend the smallest reversible mitigation with expected benefit, impact, prerequisites, owner, verification window and stop condition. Respect the operational authorization already given. A diagnostic request alone does not permit rollback, restart, traffic changes, queue replay, data repair or external communication. Preserve evidence and keep sensitive data out of notes. Use the project's escalation path for suspected exposure or loss.

If executing an authorized action, confirm the target, snapshot the baseline, make one bounded change and compare the same signals. Stop on worsening impact or an unexpected target. Check the user journey, backlog, delayed effects and data consistency over a representative window. Distinguish mitigated, recovered and root cause confirmed. Missing telemetry cannot prove recovery.

Return a timestamped timeline, current impact, evidence, uncertainty, mitigation status and next check. Draft a stakeholder update only when useful. Do not send it without authorization. For handoff use dev-handover. Preserve durable lessons via dev-knowledge with follow-up actions, owners when known, and a test for recurrence.
