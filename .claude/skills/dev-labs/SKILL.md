---
name: dev-labs
description: >-
  Explore an idea, side experiment or lab prototype before committing to build it. Use for ideias, experimentos, iniciativa propia, innovation experiments and deciding whether an idea deserves a real project. Exclude scoped delivery work and unrelated non-engineering requests.
metadata:
  author: MatSuzart
  version: "1.0.0"
---

# Labs

Start with the idea and preserve the author's attribution. Use their preferred language in conversation. Distinguish an experiment from a feature already committed to a project. For mixed requests, separate the experiment from delivery work.

## Explore

Turn the idea into a short proposal. State whom it helps, the task they struggle with, the smallest change worth trying and the observation that could disprove it. Offer a cheap test and a measurable success criterion before suggesting infrastructure. Label any proposed thresholds or time limits as suggestions. An idea discussion needs no new issue, branch or repository.

## Experiment

If asked to create a workspace, use the author's confirmed GitHub login. In this library use `labs/{login}/ideas` for the notebook branch, with `labs/{login}/{slug}/README.md` per idea. From a clean checkout `scripts/start_lab.py` starts a notebook or adds a card. Inspect existing work before resuming. Keep application code, large media and datasets outside the skills distribution.

For a requested prototype, prefer a sketch, synthetic fixtures or a small isolated demo. Use frontend-design for interface design and Playwright for browser validation when available. Choose the simplest test that answers the question. Do not treat an experiment as permission to use real user data, paid resources or production systems.

## Decide

Record the owner, hypothesis, method, baseline, observed result, limitations and decision. Mark untested ideas as untested. Attribute collaborators accurately. Preserve useful negative results.

- **Pause or archive** when the expected benefit is absent or priorities change. Keep the learning and a reason to revisit.
- **Iterate** when a specific unanswered question remains. Change one assumption and propose the next test.
- **Promote** when evidence warrants it. Draft the user outcome, evidence, risks, ownership, dependencies and acceptance criteria, then route it through dev-triage into its own repository. Keep the notebook separate from production code.

Report the current decision and one next action. Creating a repository, opening an issue and publishing a demo are separate actions requiring explicit scope.
