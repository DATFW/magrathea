# Magrathea (formerly `DATFW/botvinnik`) — what exists, read from the code

**Read on:** 2026-12-20, from the single commit `ed89ce4` (2026-12-14). The repository still calls itself ATLAS everywhere.
**Method:** the code and the docs were read separately. Where they disagree, the table says which is right.

## 1. Architecture: what is decided and actually built

| Decision | Where it is written | In the code? |
| --- | --- | --- |
| Modular monolith: one process serves the API and the compiled client | ADR-001, `api/docs/architecture.md` | **Yes.** `api/src/app.ts` mounts 7 modules under `/api/v1` and then the static client. |
| One database: PostgreSQL 16 + pgvector, graph as an edges table | ADR-002 | **Yes.** 7 tables: `users`, `sessions`, `plan_events`, `entities`, `relations`, `documents`, `chunks` (with `vector(768)`). |
| REST + OpenAPI 3.1 as the contract; tRPC rejected | ADR-003 | **Yes.** `api/docs/openapi.yaml` v0.8.0. |
| Opaque Bearer sessions + bcrypt; JWT rejected | ADR-004 | **Yes**, `modules/auth`. |
| Core entity + one table per domain | ADR-005 | **Half.** The core `entities` table exists; no per-domain tables yet (books, investments… are still plans). |
| Numbers only from deterministic engines, never from the model | ADR-006 | **Yes, and enforced.** `shared/intelligence/explain.ts` rejects any answer that contains a number it was not given (HTTP 502). |
| Local-first model behind a two-operation interface | ADR-007 | **Partly**; see section 3. |
| No Git Flow, no coverage target; SDD → Red → Green | ADR-008 | yes (process) |
| The village is the interface; no pages | ADR-009 | **Yes, as a sketch.** The village, character, the "sombra" companion, the house and the wardrobe exist; most places still lack their panels. |
| Layer rules: routes → controller → service → repository; `shared/` imports nothing from `api/` or `client/` | `docs/atlas/architecture.md` | yes |

## 2. The contract: what the API promises today

All under `/api/v1`, Bearer session except `health`, register and login.

| Area | Endpoints | Spec |
| --- | --- | --- |
| health | `GET /health` | — |
| auth | `POST /auth/register` · `POST /auth/login` · `GET /auth/me` · `DELETE /auth/session` | `specs/auth.md` |
| plan events | `POST /events` · `GET /events` | `specs/events.md` |
| plan state (the fold of events) | `GET /plan/state` | `specs/plan-state.md` |
| entities and graph | `POST/GET /entities` · `GET/PATCH/DELETE /entities/{id}` · `GET /entities/{id}/relations` · `GET /entities/{id}/chains` · `POST /relations` · `DELETE /relations/{id}` | `specs/entities.md` |
| memory | `POST/GET /documents` · `GET/DELETE /documents/{id}` · `GET /memory/search` · `GET /memory/recall` (vectors × graph) | `specs/memory.md`, `specs/recall.md` |
| intelligence | `POST /intelligence/explain` | `specs/explain.md` |

**What is not in the contract:** agents, chat or conversation, model selection, tool calls, streaming, MCP, per-domain resources (books, projects, health…), the game's own state (character, wardrobe, house).

**Who consumes it:** almost nobody yet.
- The plan and the book list still live in the browser's `localStorage`; moving them to the API is open debt #2 and #3.
- Only a few legacy files in `client/src/lofi/` and a worker call `fetch`.

## 3. The LLM: what is defined, and what is built

**Defined (ADR-007, braindump):**
- local first, in three phases: local and free → hybrid → dedicated;
- one interface, `LanguageModel`, with exactly two operations, `complete` and `embed`;
- implementations for Ollama (local) and remote HTTP, plus a router that picks one per task;
- no domain module imports a provider SDK;
- each vector records which model produced it.

**Built:**
- `api/src/intelligence/language-model.ts`: the interface, plus a check on embedding results (vector count and dimension).
- `api/src/intelligence/ollama.ts`: Ollama adapter, one request per text so vectors cannot come back out of order.
- `POST /intelligence/explain`: the only caller of `complete`. Temperature 0.2, max 400 tokens, and every answer goes through the number check.
- Tests use a deterministic fake model. **No real model has ever been exercised** (task F6.7, "Ollama running, with a chosen and pinned model", is still open).

**Not built:** `remote.ts`, `router.ts`, a log of model calls (F6.6), reindexing when the embedding model changes (F6.8), and the full pipeline "interpret → retrieve → calculate → explain" (F6.3).

**A defect found while reading.** `request-model.ts` creates **one** Ollama client with `EMBEDDING_MODEL` (`nomic-embed-text`) and uses it for both `embed` and `complete`. An embedding model cannot generate text, so `explain` would fail against a real Ollama. The configuration needs a separate completion model (for example `COMPLETION_MODEL`). The fake model hides this in tests.

## 4. Agents: were they decided? Is there anything?

**Never decided as architecture.** Only mentions exist:
- **The braindump and the PRD:** "agents in Python with LangChain, when needed" and "World Engine, agents". These were used only as the reason to pick REST over tRPC (ADR-003: the contract must be readable by Python and MCP).
- **`stack.md`:** LangChain stays out "for now, not on principle". It comes in when there is a named need, such as "a real multi-agent orchestrator", and even then behind `LanguageModel`.
- **Task F8 (MCP server, exposing recall/simulate/record-event as tools):** listed, no code.

**Closest thing to an agent that exists: the "sombra"** (`shared/intelligence/recado.ts`, `vigia.ts`, `docs/atlas/sombra.md`).
- It is the companion that follows the character and speaks about the plan and the books.
- It monitors by itself and only interrupts when a number changed (phase S5, done). Each sentence it says passes the number check.
- **It uses no model**: template sentences with real facts. S4, the phase that makes it talk through the model, is waiting on F6.7.

So for the agents front the honest summary is: **the rules exist** (numbers checked, model behind an interface, tools = domain services), **the use cases are listed** (F6.3–F6.5 advisor, F6.4 fact extraction, F8 MCP), **the agent architecture does not exist**: no orchestration, no tool registry, no runs or audit, no conversation.

## 5. Tests and quality gates

- 600 unit tests via `pnpm test`, with no network and no database.
- Integration: **the README is out of date.** It says the integration suites never ran. `docs/atlas/tarefas.md` says they ran on 2026-12-08: 102 tests green, against PostgreSQL in WebAssembly (`pnpm test:integration:pglite`). The Docker path with real Postgres + pgvector is still unexercised.
- **No CI.** There is no `.github/` folder; everything runs by hand on one machine.

## 6. Where the code disagrees with the plan

| Planned (`architecture.md`) | Reality |
| --- | --- |
| `intelligence/remote.ts`, `router.ts` | missing |
| `api/src/worker.ts` for jobs | missing (no async work yet) |
| `modules/finance`, `knowledge`, `projects`, `routine`, `simulation` | missing; finance runs only in the browser via `shared/finance` |
| `db/schema/` one file per domain | one `schema.ts` |
| Plan stored as events in the API | plan still in `localStorage` |

## 7. What this means for the three fronts

- **Game:** has the most built (village, character, sombra), but talks to almost no API. Its first real contract work is the plan and the books moving to the API.
- **LLM:** has the interface, one adapter and one verified use. It needs a real pinned model, the model-config fix, the remote adapter, the router and the call log.
- **Agents:** has rules and use cases, no architecture. This is the front where the team has to decide the most: orchestration in TypeScript, how tools are called given the two-operation interface, runs and audit, conversation and streaming, MCP.
