# Magrathea — architecture

**Status:** draft for team review, 2026-12-20. It builds on ADR-001 to ADR-009, which stay valid. ADR-010 to ADR-014 below are new and become binding once the team agrees.
**Constraint that shapes everything: zero cost.** No paid models, no paid hosting, no GPUs bought for this. Everything runs on our own machines and on GitHub's free tier.

## 1. The picture

```mermaid
flowchart TB
  subgraph GAME["apps/game — GAME front"]
    village["village · places · NPCs · panels"]
  end

  subgraph SERVER["one repository, one database, three processes"]
    api["apps/api<br/>REST /api/v1 (OpenAPI) + SSE"]
    worker["apps/worker<br/>agent runs · memory ingest · jobs"]
    mcp["apps/mcp<br/>MCP server (same tools)"]
  end

  subgraph PKG["packages — shared code"]
    contracts["contracts<br/>OpenAPI · agent protocol (Zod)"]
    agents["agents — AGENTS front<br/>runtime · tool registry · runs"]
    llm["llm — LLM front<br/>LanguageModel · router · evals"]
    engines["engines<br/>finance · graph · memory (pure)"]
    domain["domain services<br/>auth · events · entities · memory …"]
  end

  db[("PostgreSQL 16 + pgvector<br/>data · memory · job queue")]
  models["Ollama on each machine<br/>small local models"]

  village -- "REST + SSE" --> api
  api -- "enqueue run (Postgres queue)" --> worker
  api --> domain
  worker --> agents
  mcp --> agents
  agents -- "tools" --> domain
  agents -- "only through LanguageModel" --> llm
  domain --> engines
  domain --> db
  worker --> db
  llm --> models
```

**Four layers, kept apart.** The first three come from the "ai-memory" discussion.
- **Data:** Postgres and the engines. What is true.
- **Memory:** documents, vectors, typed relations, recall. What the system remembers.
- **Orchestration:** agents, runs, worker, MCP. Who works, when, and with what.
- **Model:** `LanguageModel`, the router and the evals. Which model answers.

## 2. Where everything lives

The current repository has one package. ADR-010 turns it into a pnpm workspace. That restructure is **one pull request by one person, before the fronts start**; doing it later, with seven people writing, would make every file conflict.

| I want to work on… | Folder after the restructure | Where it is today | Front / people |
| --- | --- | --- | --- |
| The game: village, places, NPCs, panels | `apps/game/` | `client/` | **Game:** Arthur, Bran |
| Models, prompts, router, evals, embeddings | `packages/llm/` | `api/src/intelligence/` | **LLM:** Matheus, Diego, Eric, Felipe (split decided on the Project) |
| Agents: runtime, tools, runs, the advisor, the sombra's voice | `packages/agents/` + `apps/worker/` | does not exist (sombra rules in `shared/intelligence/`) | **Agents:** same group |
| MCP server | `apps/mcp/` | does not exist | Agents |
| HTTP API and domain modules | `apps/api/` | `api/src/` | whoever owns the issue |
| Pure engines: finance, graph, memory | `packages/engines/` | `shared/` | domain owner |
| Contracts: OpenAPI, agent protocol | `packages/contracts/` | `api/docs/openapi.yaml` | everyone; reviewed by the other front |
| Database schema and migrations | `apps/api/src/db/` + `apps/api/drizzle/` | `api/src/db/`, `api/drizzle/` | one migration per issue |
| Team memory: decisions, findings, handoffs | `docs/memory/` | `docs/atlas/` (decisions) | everyone |
| How we work (agents and people) | `AGENTS.md`, `.claude/skills/`, `.agents/skills/` | — | Matheus |

Ownership goes into `.github/CODEOWNERS`, so GitHub asks the right front to review each change.

## 3. The agents

Agents follow the rules the project already has (ADR-006: numbers come from engines; ADR-007: the model sits behind an interface). On top of them, ADR-013 fixes the design:

```mermaid
sequenceDiagram
  participant G as Game (NPC)
  participant A as api
  participant W as worker (agent runtime)
  participant M as LanguageModel (local)
  participant D as domain services

  G->>A: POST /agents/advisor/runs {question}
  A->>W: enqueue run (Postgres)
  A-->>G: 202 + run id, SSE stream opens
  loop at most 6 steps
    W->>M: prompt + protocol + allowed tools
    M-->>W: proposed tool call (JSON)
    W->>W: validate (Zod) · check permission
    W->>D: execute read tool
    D-->>W: result (numbers from engines)
    W-->>A: step saved (agent_steps) → SSE
  end
  W->>W: final answer passes the number check
  W-->>G: answer, or a proposed change the user must confirm
```

- **An agent is configuration, not a process:** id, prompt version, allowed tools (5 at most), model route, step and time limits. All agents run in the same worker.
- **The first agents:**

  | Agent | What it does | Tools |
  | --- | --- | --- |
  | Advisor (F6.3/F6.5) | Answers "can I change this in February?" | plan state, scenarios, recall |
  | Extractor (F6.4) | Turns a note into entities and relations | proposes changes, never writes |
  | Sombra voice (S4) | Speaks through the model | only what `verifyAnswer` lets through |
  | Librarian | Answers "what did the book in March lead to?" | recall, chains |

- **Multi-agent only for a named need.** We start with single agents that use tools. An orchestrator delegating to other agents comes in when one agent with 5 tools clearly cannot do the task.

## 4. Branches and environments (ADR-014)

**Three branches (`main`, `stage`, `production`)? No.** A branch per environment means every change gets merged three times, and the branches drift apart. Environments come from **tags and deploys**, not from branches:

| Thing | Rule |
| --- | --- |
| `main` | The only long-lived branch. Protected: pull request, one review from someone other than the author, green CI. The default branch is renamed from `master` to `main` in the restructure. |
| Work branches | `<front>/<issue>-<slug>`, for example `game/42-market-panel` or `agents/57-advisor-tools`. They live 1–3 days and are deleted after merge. |
| Environments now | **Local only.** Everyone runs the whole system on their own machine (PGlite + Ollama). Zero cost. |
| Later, when there is a shared environment | `main` deploys to **staging** automatically, and a tag `vX.Y.Z` deploys to **production**. A hotfix branches from the tag and merges back into `main`. |

## 5. New architecture decisions

### ADR-010 · Three processes, one repository, one database

**Decision.** Turn the repository into a pnpm workspace with `apps/` (game, api, worker, mcp) and `packages/` (contracts, engines, llm, agents). The api, worker and mcp processes share code and the same Postgres. Jobs go through a **queue inside Postgres** (pg-boss or graphile-worker); there is no Redis or Kafka.
**Why.** ADR-001 said to split off a worker "when there is real async work". Agent runs take seconds to minutes and must not hold an HTTP request open, and MCP needs its own entry point. That is the need. Separate repositories or databases would buy nothing for a single product.
**Cost.** A one-off restructure PR, and three processes to start in development (one `pnpm dev` runs them all).
**Revisit when.** One process needs to scale or be deployed on its own, for example inference on a different machine.

### ADR-011 · One protocol for agents, and evals instead of training

**Decision.** `packages/contracts` defines, with Zod (exported as JSON Schema):
- messages and roles;
- tool call, tool result and tool error;
- run events.
The runtime, the MCP server, the logs and the eval sets all use these schemas. **The model proposes, the runtime decides:** each tool call is validated against its schema, then checked for permission, executed under control, and its result is returned in structured form. Invalid output is retried at most twice and then fails visibly.
Evals run at three levels:
- **answer:** for example, the number check;
- **tool call:** right tool, right arguments;
- **task end to end:** did it actually work.
They use held-out cases. CI runs them with the fake model; the real local models run them on demand, before any model or prompt change. **No model training** in this project.
**Why.** Small local models produce plausible JSON without knowing when to use a tool ("protocol is not skill"). Reliability therefore has to live in the runtime and be measured. Keeping one protocol also means the logs of real runs become test cases later.
**Cost.** Writing and maintaining eval cases. It is the price of knowing whether a change made things better.

### ADR-012 · Memory: hybrid search, local embeddings, two memories kept apart

**Decision.**
1. Recall becomes **hybrid**: Postgres full-text search (`tsvector`) + vector similarity + the graph (already there). Everything stays in Postgres.
2. Embeddings stay local. Before real data exists, the team decides whether to keep `nomic-embed-text` (768 dimensions, through Ollama) or switch to `all-MiniLM-L6-v2` (384 dimensions, runs on CPU inside Node with transformers.js). Changing later is a migration with reindexing.
3. Relations gain the kinds `causes`, `fixes` and `contradicts`. "What did the system know on date X" comes from the event log (`as_of`), which already exists.
4. **Two memories, never mixed.**
   - **Product memory:** a user's facts, in Postgres, private to that user.
   - **Team memory:** what our coding agents and people learn. It is Markdown in `docs/memory/`, with front matter (author, date, type, relations), versioned by Git. Searching it needs no server.
**Why.** Hybrid recall clearly beats text search alone in the reference benchmark (0.617 → 0.779 Hit@5, as reported by its author). Markdown in Git gives the team shared, auditable memory for free. A central memory server would mean hosting, which means cost.
**Revisit when.** The team memory outgrows grep, or more than one product user needs shared knowledge.

### ADR-013 · Agents: a runtime that decides, small agents with few tools

**Decision.** The design in section 3:
- agents are configurations run by one runtime in the worker;
- at most 5 tools and 6 steps per agent;
- routing between agents is done by code first, and by a small model only when code cannot decide;
- read tools run directly, write tools return proposals the user confirms in the game;
- every run and step is stored (`agent_runs`, `agent_steps`) and streamed over SSE (Postgres `LISTEN/NOTIFY` carries the steps from the worker to the api);
- every final answer passes the number check.
**MCP.** `apps/mcp` exposes the same tool registry, with the same schemas and permissions. It is used internally first, by our own coding agents and for testing tools by hand. Opening it as a product feature is a later decision.
**Why.** This is how you get reliable behaviour out of small free models: few choices per step, everything validated, nothing written without a human, and every run explainable afterwards.
**Revisit when.** Evals show a task that one agent with 5 tools cannot complete; then consider an orchestrator agent.

### ADR-014 · Trunk-based branches, environments from tags

**Decision.** Section 4: a single long-lived `main`, short work branches per issue, no `develop`, `stage` or `production` branches, and environments that come from tags and deploys once they exist.
**Why.** With seven people, long-lived branches per front or per environment turn every integration into a large merge, and keep each front working against an old version of the others.
**Revisit when.** Several released versions must be supported at the same time.

## 6. Still open

Four questions are still open: the embedding model, the local text model, who restructures the repository, and whether the game goes beyond the village. Each one, with options and a recommendation, is in [call-summary.md](call-summary.md#open-questions-options-and-a-recommendation).
