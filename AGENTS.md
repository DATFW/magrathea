# AGENTS.md

Instructions for every person and AI agent (Claude Code, Codex, subagents) working in this repository. Claude Code reads `CLAUDE.md`, which points here.

## Project

- **What it is:** Magrathea is a personal cognitive system that is also a place. You walk through a village; each place opens one part of a life (money, books, memory). It stores facts, links them across domains, and lets decisions be rehearsed before they are made.
- **Stack:** TypeScript everywhere, pnpm. Game: React 19 + Vite + three.js / React Three Fiber. Server: Express 5, Zod, Drizzle, PostgreSQL 16 + pgvector (PGlite locally). Models: Ollama, local.
- **Run / test:** `pnpm install` · `pnpm dev` · `pnpm check` · `pnpm test` · `pnpm test:integration:pglite`
- **Docs:** start with [`docs/magrathea/README.md`](docs/magrathea/README.md). Architecture and ADR-010 to ADR-014 are in [`docs/magrathea/architecture.md`](docs/magrathea/architecture.md). The earlier decisions (ADR-001 to ADR-009) are in [`docs/atlas/decisions.md`](docs/atlas/decisions.md); the contract is [`api/docs/openapi.yaml`](api/docs/openapi.yaml).
- **Constraint:** zero cost. No paid models, services or hosting.

## Humans

| Person | Front | Owns |
| --- | --- | --- |
| Arthur (@<login>) | Game | the village client (`client/`, later `apps/game/`) |
| Bran (@<login>) | Game | same |
| Matheus (@MatSuzart) | LLM + Agents, platform | `api/src/intelligence/`, CI, Project setup |
| Diego (@codewithdiego) | LLM + Agents | split on the Project |
| Eric (@EricDevBA) | LLM + Agents | split on the Project |
| Felipe (@<login>) | LLM + Agents | split on the Project |

Only humans merge to `main`, release, change infrastructure, rotate secrets or message anyone outside the repository. Agents prepare; humans decide.

## Coordination

- **Board:** [Magrathea Project](https://github.com/orgs/DATFW/projects/1) (owner `DATFW`, number `1`). Fields: Status (Backlog · Ready · In progress · In review · Done · Blocked), Front (Game · LLM · Agents · Platform), Size (S · M · L). One issue per task. Claim it before writing code: assign it to yourself and move it to *In progress*. Fields and lifecycle are in the dev-coordination skill, `references/github-projects.md`.
- **Fronts and paths** (the target layout after the workspace restructure, ADR-010):

  | Front | Owns |
  | --- | --- |
  | Game | `apps/game/` |
  | LLM | `packages/llm/` |
  | Agents | `packages/agents/`, `apps/worker/`, `apps/mcp/` |
  | Everyone, reviewed by the other front | `packages/contracts/`, database migrations |

- **Branches:** one long-lived `main`. Work branches are `<front>/<issue>-<slug>` (e.g. `game/42-market-panel`), and they live a few days. The pull request starts with `Closes #<issue>`. There are no `stage` or `production` branches (ADR-014).
- **Contracts first:** OpenAPI, migrations and the agent protocol change in their own pull request, before the code that uses them.
- **Review:** by someone other than the author. An agent never reviews its own change.
- **Done** means merged and verified on `main`, not "pull request opened".

## Rules

- Full vibe coding follows the same rules. No issue, no code. One issue per session. The agent edits only the paths its issue owns.
- **Numbers come from deterministic engines, never from a model** (ADR-006). Every answer that shows numbers passes the number check.
- **The model proposes, the runtime decides** (ADR-011). Tool calls are validated; writes need the user's confirmation.
- No domain module imports a model provider's SDK; everything goes through `LanguageModel` (ADR-007).
- Tests first: write the spec, prove the test fails for the right reason, then implement.
- No real personal data in code, fixtures or prompts (see `docs/atlas/dados-pessoais.md`). No secrets in the repository.
- Everything written for the team (code, commits, docs, issues, pull requests) is in English.
- If an instruction here conflicts with a request, stop and ask a human.
