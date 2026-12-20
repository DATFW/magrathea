# Magrathea — kickoff call summary

**Date:** 2026-12-20

## Decisions

1. **Name.** The project is called **Magrathea**; the repository was renamed from `DATFW/botvinnik` to `DATFW/magrathea`, and its default branch from `master` to `main`.
2. **Three fronts, two teams.**
   - **Game:** Arthur and Bran.
   - **LLM and agents:** Matheus, Diego, Eric and Felipe.
3. **Stack.** We keep the stack already in use, TypeScript end to end, with Drizzle and PostgreSQL + pgvector. The agents are written in TypeScript too; there is no Python service.
4. **Zero cost.** No paid models or hosting. Models run locally through Ollama.
5. **Tasks.** On a GitHub Project in the DATFW organization. Every task is an issue, and no other board is kept.
6. **Working method.** The team skill library is installed inside the repository (`.claude/skills/` for Claude Code, `.agents/skills/` for Codex, plus `AGENTS.md`), so cloning is the whole install. Anyone working fully through AI agents starts each session from an issue: *"Work on issue #42."* The agent then claims the issue, branches, writes the test first and opens the pull request by the team rules. The step-by-step guide is in [README.md](README.md#vibe-coding-the-skill-library).
7. **Architecture.** The direction is set in [architecture.md](architecture.md): one repository, one database and three processes (api, worker, mcp); a single agent protocol validated by the runtime; hybrid memory; trunk-based branches. The team reviews it before it goes into the repository.

## Open questions: options and a recommendation

### 1. Which embedding model

Our content is mostly Portuguese, so the model has to handle it well. Changing it after real data exists means reindexing everything, so this is decided now.

| Option | For | Against |
| --- | --- | --- |
| **A.** Keep `nomic-embed-text` (768 dimensions, through Ollama) | Already wired, with tests and a migration | Needs Ollama running just to embed; trained mostly on English |
| **B.** `all-MiniLM-L6-v2` (384, on CPU inside Node with transformers.js) | Small (~90 MB), no Ollama needed, fast | Trained on English; weak on Portuguese |
| **C.** A small multilingual model (384), for example `multilingual-e5-small`, also through transformers.js | Same benefits as B, and built for Portuguese | Means changing the vector column (a migration, cheap while there is no data) |

**Recommendation:** C, confirmed by a short eval. Write 20 Portuguese questions about sample documents and measure whether the right document comes back in the top 5 with A and with C. It takes about an hour and costs nothing.

### 2. Which local model generates text, and the configuration fix

**Fix, whatever we choose.** `request-model.ts` uses the embedding model to generate text, which fails against a real Ollama. Add a separate `COMPLETION_MODEL` setting.

| Option | Runs on | Trade-off |
| --- | --- | --- |
| **A.** A 3–4B model (for example `qwen2.5:3b`) | any laptop, 8 GB RAM, CPU only | fast and runs everywhere, but weak at choosing tools |
| **B.** A 7–8B model (for example `qwen2.5:7b` or `llama3.1:8b`) | about 8 GB of GPU memory, or 16 GB RAM (slow on CPU) | much better at following the protocol, but not every machine can run it |
| **C.** Both, through the router: 3B to classify and route, 7–8B for agent steps and explanations | either | best quality per machine; a weak machine falls back to the 3B model for everything |

**Recommendation:** C.
- **Step 1:** everyone posts their RAM and GPU in the issue.
- **Step 2:** run our evals on the candidate models.
- **Step 3:** pin the exact Ollama tags in `.env.example`.

The model names above are candidates to test, not decisions.

### 3. Who restructures the repository into `apps/` + `packages/`

| Option | For | Against |
| --- | --- | --- |
| **A.** Matheus alone | knows the whole codebase | one person becomes the bottleneck; the game front sees the result only at the end |
| **B.** Matheus paired with someone from the game front (Arthur or Bran) | `client/` is what moves the most, and the game front learns the new layout while it is built | needs two people's time at once |
| **C.** Migrate gradually, one folder at a time, while the fronts work | nobody stops | every pull request conflicts for weeks; this is what the restructure is meant to avoid |

**Recommendation:** B, as one pull request in 1–2 days, with no other pull requests merged meanwhile. The fronts can spend those days on issues and evals.

### 4. Does the game go beyond the village?

| Option | What it means | Architecture impact |
| --- | --- | --- |
| **A.** The village only (ADR-009): places that open panels | the current plan | none |
| **B.** Single-player game mechanics tied to real life: a goal becomes a quest, a habit kept becomes progress, places unlock as domains are filled | gives a reason to come back every day, which ADR-009 says the project needs | none: it is game logic over the same API |
| **C.** Multiplayer: visiting a friend's village, shared places | social | high: reopens ADR-001 and ADR-004, needs a realtime server and shared data, and hosting stops being free |

**Recommendation:** A for the first deliverable, then B. No multiplayer while the project is single-user and costs nothing.

## Next steps

| What | Who |
| --- | --- |
| Review architecture.md and settle its open questions | everyone |
| Install the skill library and `AGENTS.md` (this pull request) | Matheus |
| Restructure the repository into `apps/` + `packages/` (one pull request, before the fronts start) | to decide |
| Create the GitHub Project, its fields and the first issues | Matheus |
| Give Arthur, Bran and Felipe access to the repository | Matheus |
| Install Ollama with the pinned models, and run `gh auth refresh -s project` | everyone |
