# Magrathea

A personal cognitive system that is also a place. You walk through a village at night; each place opens one part of a life: money, books, memory. Magrathea stores facts, links them across domains, and lets decisions be rehearsed before they are made.

The question it exists for is not *"how much did I spend on books?"* but **"the book I read in March led to what?"**

## New here? Start with this

1. **Read [`docs/magrathea/README.md`](docs/magrathea/README.md)**: who works on what, the rules, and how to work with AI agents here.
2. **Pick a task** on the [Magrathea Project](https://github.com/orgs/DATFW/projects/1). Every task is an issue. No issue, no code.
3. **Open your agent** (Claude Code or Codex) at the repository root and say *"Work on issue #N."* The team skills in `.claude/skills/` and `.agents/skills/` load by themselves, and [`AGENTS.md`](AGENTS.md) has the rules.

## Teams

| Front | People | Code |
| --- | --- | --- |
| Game | Arthur, Bran | the village (`client/`, moving to `apps/game/`) |
| LLM | Matheus, Diego, Eric, Felipe | models, prompts, router, evals (`api/src/intelligence/`, moving to `packages/llm/`) |
| Agents | same group | agent runtime, tools, MCP (moving to `packages/agents/`, `apps/worker/`, `apps/mcp/`) |

## Run it

```bash
pnpm install
pnpm dev                    # the village, http://localhost:3000
pnpm test                   # unit tests, no network or database
pnpm check                  # typecheck
```

The API needs a database, but nothing has to be installed for it. It is PostgreSQL in WebAssembly, and the data lives in `.dados/dev`:

```bash
pnpm db:dev                 # serves on port 55433; Ctrl+C stops it, the data stays
pnpm api:dev                # in another terminal, with DATABASE_URL from .env.example
pnpm test:integration:pglite  # integration tests on a throwaway in-memory database
```

Delete `.dados/` to start from zero. Models run locally through [Ollama](https://ollama.com); nothing in this project costs money.

## What is built

- **Financial engine** (`shared/finance/`): a 66-month projection, reconciliation against statements, scenarios, rent vs loan.
- **Graph** (`shared/graph/`): path composition with cycles and ranking.
- **Memory** (`shared/memory/`, `api` memory module): documents split into chunks, vector search, and recall that combines vectors with the graph.
- **API** (`api/`): auth, plan events, plan state, entities and relations, memory, and `POST /intelligence/explain`.
- **The village** (`client/`): the character, the "sombra" companion, the house and the wardrobe. Most places still lack their panels.

What is missing, and why, is in [`docs/magrathea/current-state.md`](docs/magrathea/current-state.md).

## The rule of the intelligence layer

Calculation is deterministic and tested; the model interprets and explains. This is **checked in code**, not asked in a prompt:

> Every number in an answer has to be one of the numbers given.

An answer that breaks it returns 502 and is not delivered. Rounding counts as inventing.

## Documentation

| Document | What it gives you |
| --- | --- |
| [`docs/magrathea/README.md`](docs/magrathea/README.md) | team overview and the vibe coding guide |
| [`docs/magrathea/architecture.md`](docs/magrathea/architecture.md) | diagrams, where each thing lives, agents, branches, ADR-010 to ADR-014 |
| [`docs/magrathea/current-state.md`](docs/magrathea/current-state.md) | what exists in the code and what is missing |
| [`docs/magrathea/call-summary.md`](docs/magrathea/call-summary.md) | kickoff decisions and open questions |
| [`AGENTS.md`](AGENTS.md) | rules for people and agents |
| [`api/docs/openapi.yaml`](api/docs/openapi.yaml) | the HTTP contract |
| [`docs/atlas/`](docs/atlas/) | the original design docs (ADR-001 to ADR-009, braindump, lobby), written under the old name (ATLAS), translated from Portuguese |

## Art

The 3D models and characters are by **Kenney**, under **CC0 1.0**: [Fantasy Town Kit](https://kenney.nl/assets/fantasy-town-kit) and [Mini Characters](https://kenney.nl/assets/mini-characters). The licences travel with the files in `client/public/assets/`. The style reference is [lofi-lobby](https://github.com/YudiG12/lofi-lobby) (MIT); only its techniques were copied (long-lens camera at 42°, distance fog, fading what hides the character), not its art.
