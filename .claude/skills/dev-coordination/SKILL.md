---
name: dev-coordination
description: >-
  Plan and run work shared by several people or AI agents in one project: split a goal into independent tasks, assign roles and file ownership, isolate each writer in a worktree, define handoff contracts and integrate results. Use for multi-agente, trabalho em equipe, orquestração, paralelizar tarefas or coordinating subagents. Skip single-writer tasks.
metadata:
  author: MatSuzart
  version: "1.1.0"
---

# Coordinate people and agents

Read the project's AGENTS.md (or CLAUDE.md) and its coordination board. They define roles, branch names and who may approve. The board is the GitHub Project that AGENTS.md names; when it names none, the board is `docs/agents/STATUS.md`. With a GitHub Project, follow [references/github-projects.md](references/github-projects.md): the Project is the only board, and no Markdown copy of it is kept. When they are missing and writing is in scope, propose them from this library's `templates/team/`. Project rules win over this skill.

## Split the work

Start from one goal with an acceptance example. Break it into tasks that each produce a reviewable result on their own. A task is parallel only when it needs no other task's output, touches no file another task touches and does not have to land in the same change as another. Otherwise sequence it. Shared contracts (API schema, DB migration, shared types) go first, owned by one task, and the others build on the merged contract.

For each task record: id, goal, acceptance example, owned paths, read-only paths, role, dependencies, branch and the check that proves it done. Keep tasks small enough to review in one sitting.

## Board on GitHub Projects

One issue per task, on the Project. The issue body holds what the split above records: goal, acceptance example, owned paths, read-only paths, dependencies and the proving check. Claim by assigning the issue to the human who drives you and moving it to *In progress* before the first edit. The branch name and the pull request reference the issue (`Closes #<n>`), so merging moves the card. Never start writing code without an issue; if none exists, draft one and ask a human to confirm it.

## Roles

| Role | Does | Never |
| --- | --- | --- |
| Orchestrator | Splits work, keeps the board, integrates in dependency order, reports to the humans. | Writes feature code while others are writing the same area. |
| Implementer | Delivers one task with dev-implementation inside its owned paths. | Edits paths outside its claim; approves its own work. |
| Reviewer | Applies dev-pr-review to a diff it did not write. | Reviews output it produced or fixes the code it is reviewing. |
| Verifier | Applies dev-qa on the integrated revision. | Marks a check passed without running it on that revision. |

One agent may hold several roles over time, never author and reviewer of the same change. A human owns merge to the protected branch, releases and anything outward-facing unless AGENTS.md delegates it explicitly.

## Isolate writers

One writer per set of files. Each implementer works on its own branch, `agent/<role>/<task-id>` unless the project says otherwise, preferably in its own git worktree. Before writing, claim the task on the board with owned paths. If you need a file someone else owns, stop and ask the owner or the orchestrator; do not edit it and "mention it later". Rebase on the integration branch before handing off, never force-push a branch someone else is building on.

## Hand off

Every handoff between agents uses the dev-handover format and also states: task id, branch and head commit, owned paths touched, checks run with results, checks not run, and the exact next action for the receiver. The receiver verifies the commit and reruns the focused check before building on it. Treat another agent's report as a claim, not proof.

## Integrate

Merge in dependency order into the integration branch. After each merge rerun the focused checks of the merged task and of anything that depends on it. On conflict, the owner of the conflicting paths resolves it. Run dev-qa on the integrated revision, not on individual branches, before any release discussion. Update the board: done means merged and verified, not "PR opened".

## Report

Return the board state: each task with owner, branch, status (planned, claimed, in review, merged, verified, blocked) and evidence link; blockers with who can unblock them; and the next integration step. Delegating work never widens authorization: agents inherit the humans' scope, not more.
