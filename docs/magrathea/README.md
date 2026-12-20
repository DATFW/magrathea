# Magrathea — overview

A personal cognitive system that is also a place: you walk through a village, and each place opens one part of your life (money, books, memory). It stores facts, links them across domains, and lets you rehearse decisions before making them. Repository: `DATFW/magrathea` (formerly `botvinnik`).

## Teams

| Front | People | Works in |
| --- | --- | --- |
| Game | Arthur, Bran | `apps/game/` |
| LLM | Matheus, Diego, Eric, Felipe | `packages/llm/` |
| Agents | same group | `packages/agents/`, `apps/worker/`, `apps/mcp/` |

## The rules everyone follows

- **Zero cost.** Local models through Ollama, PGlite for development, the GitHub free tier. No paid services.
- **Stack.** TypeScript everywhere. React + three.js for the game. Express, Zod and Drizzle on PostgreSQL + pgvector for the server.
- **Numbers come from deterministic engines, never from a model.** This is checked in code.
- **The model proposes, the runtime decides.** Every tool call is validated, and writes need the user's confirmation.
- **Tasks live on the GitHub Project.** No issue, no code. Branch `<front>/<issue>-<slug>`, the pull request says `Closes #<issue>`, review by someone other than the author, only humans merge.
- **Branches.** One long-lived `main`. There are no `stage` or `production` branches; environments will come from tags.
- **Skills.** The team skill library lives inside the repository (`.claude/skills`, `.agents/skills`) and `AGENTS.md` explains how to use it. That matters most for anyone working fully through AI agents.

## Vibe coding: the skill library

If an AI agent writes most of your code, this part is for you.

**What it is.** A set of instructions (skills) that your coding agent loads by itself when you open this repository. They make the agent work the way the team agreed: claim the issue, write the test first, touch only its own paths, open a proper pull request, and hand off cleanly.

**Where it is.** In the repository, so cloning it is enough. There is nothing to install separately.

| File or folder | Read by |
| --- | --- |
| `.claude/skills/` | Claude Code |
| `.agents/skills/` | Codex |
| `AGENTS.md` (and `CLAUDE.md`, which points to it) | every agent; the team rules |

**One-time setup.** Install `gh`, log in, run `gh auth refresh -s project` so the agent can move cards on the Project, and install Ollama.

**How to work.**
1. Pick an issue on the [Project](https://github.com/orgs/DATFW/projects/1). **No issue, no code**: if it doesn't exist, ask your agent to draft it, and you confirm it.
2. Open your agent at the repository root and start with the issue: *"Work on issue #42."*
3. The agent will read `AGENTS.md`, assign the issue to you and move it to *In progress*, and create the branch `<front>/42-<slug>`. It writes the test first, edits only the paths the issue owns, and opens a pull request that starts with `Closes #42` and lists the checks it ran.
4. Get the review from another person, or from a fresh agent session driven by someone else, with *"Review PR #57 using dev-pr-review."* Never review your own change.
5. A human merges. If you stop halfway, ask for a handoff with *"Write a handoff for issue #42"*, so the next person or agent can continue.

**The skills you will use most.**

| Skill | When |
| --- | --- |
| `dev-workflow` | the entry point; picks the right skill for the request |
| `dev-coordination` | issues, the Project, several agents at once |
| `dev-implementation` | writing the change, test first |
| `dev-api-contract` | any OpenAPI or contract change, which lands before the code that uses it |
| `dev-pr-review` | reviewing someone else's pull request |
| `dev-qa` | checking the result for real, in the browser or against the API |
| `dev-handover` | stopping in the middle and passing the work on |
| `scalable-node-rest` | the standard for the API: structure, auth, tests |

**Don't edit the skills inside this repository.** They come from the team library and are updated by a pull request. If a rule doesn't work for you, open an issue so the library improves for everyone.

## Read next

| Document | What it gives you |
| --- | --- |
| [architecture.md](architecture.md) | the diagram, where each thing lives, the agents, branches, ADR-010 to ADR-014 |
| [current-state.md](current-state.md) | what already exists in the code, and what is missing |
| [call-summary.md](call-summary.md) | what the kickoff call decided |
