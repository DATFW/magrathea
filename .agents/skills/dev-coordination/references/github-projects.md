# Board on GitHub Projects

Use this when AGENTS.md names a GitHub Project as the board. The Project is the single source of truth for who is doing what; issues hold the task, pull requests hold the change.

## Setup (once per person)

- `gh auth login`, then `gh auth refresh -s project`, which adds the scope that the Project commands need.
- Read the Project's number and owner from AGENTS.md (for example `owner: DATFW`, `number: 1`). Never guess them; if they are missing, ask.

## Fields the board relies on

| Field | Values | Meaning |
| --- | --- | --- |
| Status | Backlog · Ready · In progress · In review · Done · Blocked | Ready = has an acceptance example and owned paths. Done = merged and verified. |
| Front | set by the project (e.g. Game · Agents · LLM · Platform) | which team owns the result |
| Size | S · M · L | L means split it before starting |
| Assignees | the human driving the work | an agent never holds a task without a human assigned |

If the project uses other names, AGENTS.md wins; map these rules onto its fields.

## Task lifecycle

1. **Create.** Open an issue with the project's issue template, or with `gh issue create --title "<goal>" --body-file <file> --project "<project title>"`. The body has the goal, an acceptance example, owned paths, read-only paths, dependencies (`Depends on #n`) and the check that proves it done.
2. **Claim, before the first edit.**
   - Assign the issue: `gh issue edit <n> --add-assignee <login>`.
   - Move it to *In progress*. Find the item, field and option ids with `gh project item-list <number> --owner <owner> --format json` and `gh project field-list <number> --owner <owner> --format json`, then run `gh project item-edit --id <item> --project-id <project-id> --field-id <status-field> --single-select-option-id <option>`.
   - If you cannot move the card, say so in the issue rather than skipping the claim.
3. **Branch.** Name it as AGENTS.md says, by default `<front>/<issue>-<slug>`. Work in your own worktree when other agents write in the same clone.
4. **Pull request.** Its body starts with `Closes #<n>`, lists the owned paths touched, the checks run with results and the checks not run. Move the card to *In review*.
5. **Review.** By another person, or by an agent in a fresh session driven by someone other than the author. Review comments go on the pull request, not in chat.
6. **Done.** A human merges. Closing the issue through `Closes #<n>` moves the card. Then confirm the check on the integrated branch and move the card from *In review* to *Done* only after that.
7. **Blocked.** Move it to *Blocked* and comment what blocks it and who can unblock it. Never leave a card *In progress* while nobody is working on it.

## Rules for full vibe coding

These apply when an agent writes most or all of the code:

- No issue, no code. An agent that is asked to "just build X" drafts the issue first and asks the human to confirm the scope and the owned paths.
- One issue per session. If the work grows, open a new issue instead of widening the current one.
- The agent edits only the paths the issue owns. When it needs another path, it stops and comments on the issue.
- Contract changes (OpenAPI, migrations, shared types) get their own issue and land before the code that depends on them.
- Claims written in the issue or PR, such as "tests pass" or "works in the browser", need the command or the evidence next to them.
- The agent never merges, never pushes to the default branch, never closes another person's issue, and never edits the Project's fields or views beyond its own card.
