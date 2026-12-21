# ATLAS — the whole project

This document is not the game phase's list. It is the **whole project**: what
ATLAS has to be, by phases, with what is done, what is missing and what is
blocked. The previous version of this file only listed the lobby, and that gave
the wrong impression — that the lobby is the project.

## The honest verdict, before the tables

**December 2026 closed the widest gap: the world became the application.** Five
buildings open panels with his numbers, the character is him, and there is a
creature that follows him and tells him facts from the plan.

Underneath: 589 green tests, a finance engine that projects 66 months and
reconciles with the bank statement, a graph inside Postgres, vector memory,
hybrid recall, authentication with opaque sessions.

On top, and it is no longer the stall alone: the bank, the market with the
clothing shop, the registry office, the house with the weekly wardrobe, the
tower with the 2027 calendar, and the shadow. What is missing can be named and is
less than it was:

1. **The intelligence has a caller but no voice.** `POST /intelligence/explain`
   exists and the verifier is tested; what doesn't happen yet is a model writing
   a sentence that reaches the world. The shadow speaks with template sentences
   (S2, S3) because S4 waits for Ollama to be running.
2. **Two of the four domains have a place in the world.** Money and books do;
   vector memory and the graph are still API with no interface. The question that
   justifies ATLAS — "the book I read in March led to what?" — still has no other
   end of the arrow.
3. **The art stopped being a sketch only for the character.** The Aseprite sheets
   are final; the buildings are still the CC0 kit, and that is here to stay.

The phases below are ordered by how much they close that gap.

---

## F0 · Foundations — **done**

| Piece | Status |
| --- | --- |
| Pure finance engine (66 months, strategies, scenarios, wizard, surface) | done, 99 tests against the original spreadsheet |
| Graph path composition (`shared/graph/chains.ts`) | done |
| Fold of the event log → plan state, and the reverse | done |
| Document chunking and hybrid recall (pure engines) | done |
| API: auth with opaque Bearer sessions, events, entities, plan, memory | written; **never exercised against Postgres** (see Debt) |
| Model boundary: `LanguageModel` interface + Ollama adapter | the interface and `embed` wired; `complete` **has no caller** |
| Valid OpenAPI 3.1, 0.7.0 | done |
| Art production chain (headless Aseprite + PixelLab, palette enforced) | done |

## F1 · The world — **done, and it is a sketch**

| Piece | Status |
| --- | --- |
| Ground, light, shadows, rain, dust, lamps | done |
| A character that walks (WASD, click, run), collision with subdivision, a camera that follows and zooms | done |
| The village: houses with volume, big roofs, trees, fence | done |
| The lobby is the application: it takes `/`, full screen, no header | done |
| Hotspots: approach, `E`, panel, `Esc` | done |
| The `lofi-lobby` copy becomes the front door (`/`); the old application stays at `/antigo.html` | done |
| The five places open real panels, in a frame over the world (`/painel.html?lugar=…`) | done |
| The world's interface in Portuguese | done |
| The multiplayer connection switched off behind `MULTIJOGADOR` — it was 126 WebSocket failures against a room that isn't ours | done |

## F2 · The bank — finance as a place

The **medieval bank** replaces the stall as the place for financial control.
Stone, portico, arcade, vault — a place where money is kept reads as a place
where money is kept, and that does half the job a merchant sprite did badly.

| # | Task | Status |
| --- | --- | --- |
| F2.1 | The building: stone, portico over columns, arcade, slate roof | **done** |
| F2.2 | The 66-month shelf | **dead** — tried twice, refused on the third. See the note below |
| F2.3 | The ledger: `E` opens the 66 months, readable | **done**, and now on a book page instead of a dark modal |
| F2.4 | The decision wizard inside the bank | done |
| F2.5 | Edit a month and pin the statement balance **from inside the world** | missing |
| F2.8 | **The bank looking like a bank** | **done with what there was** — podium, staircase, colonnade, light through the door, lamps. No new packages |
| F2.9 | Chests, vault and scales **inside** the portico — what is missing to say "treasury" and not just "civic building". They come from Kenney's *Survival Kit* or *Pirate Kit*, both CC0 | download one of the two |
| F2.6 | Looking at a jar and having the number spoken — precision without a grid | **dead with the jars** (F2.2) |
| F2.7 | The **scenarios** as part of the bank | **done** — "The paths" tab, 18 endings ordered by money, with the cost of choosing each |
| F2.10 | The **sensitivity surface** as part of the bank | **done** — break-even line first, grid after |

### Note on the 66-month shelf (F2.2) — dead

Built twice, removed twice, and **refused on the third by the project's author, in
December 2026**, when it was proposed again:

> "jars?? it's a really bad idea .. let us walk into the bank .. see the
> finances"

The decision is not about the execution — it is about the idea. What it says,
and what the two attempts hadn't understood: **the façade is not where the
numbers live. The façade says there is a bank there; you go in to see them.** One
jar per month is a bar chart disguised as an object, and a bar chart inside a
game is the finance app peeking through — which is what the lobby exists to
avoid.

In December 2026 the shelf math (`jarSlot`, `jarX`, `jarY`, `jarZ`, `JAR_ROWS`,
`JAR_COLS`) left `village.ts`. It was exported, documented and **had never been
called by anyone**: dead code describing a living idea, which looks like a piece
waiting to be wired instead of a decision made. A tombstone stayed there
explaining why, so there won't be a fourth attempt.

What stays in its place: the prompt at each place's door stopped being a noun —
"E The bank" — and became what you do there, "E enter the bank". It was the only
group of prompts in the village that didn't say a verb, and they were precisely
the five that open the application.

What follows below is the record of the two attempts, kept because it explains
*why* the third was refused.

**First version:** the *jar's height* was the balance. It seems obvious and isn't
— 66 cylinders of different heights don't read as jars, they read as bars. A bar
chart inside a game is the finance app peeking through again, which is precisely
what the lobby exists to avoid.

**Second version:** all jars the same, varying the filling. The metaphor was
right — a half-full jar of coins — and it still didn't work: twelve columns by six
rows of small objects read as a texture, not as 66 things, and the lit grid
covered the whole bank.

**The diagnosis worth more than both:** the project's author, who knew what it
was about, asked "what are those yellow things?". When the person the thing was
designed for doesn't recognize it, the idea isn't working — and that is better
data than any opinion on whether it looks pretty.

**What was left unsolved, and is no longer solved here:** 66 of anything is a lot
to read at a glance. The answer is not to show fewer jars — it is to not show
jars. The question "how much was it in November?" wants a number aligned in a
grid, and that grid exists, inside the bank, in the ledger tab.

### The eleven pages, and where they went

Deleted in December 2026, along with the `AppShell`, `wouter`, the `/financeiro`
route and `NotFound`. `App.tsx` is the lobby and nothing else.

| Old page | Where it is in the world |
| --- | --- |
| `Simulador`, `Fluxo` | bank · **Ledger** (month by month) |
| `Panorama` | bank · **Ledger** (year by year, timeline) |
| `Cenarios` | bank · **The paths** |
| `Sensibilidade` | bank · **Rent vs loan** |
| `Mudanca` | bank · **Rent vs loan** (the rent ceiling) |
| `Estrategias` | bank · **The council** (the levers) |
| `Compra`, `AlugarComprar`, `Emprestimo`, `Mestrados` | **The registry office** |
| — | bank · **The council** (the wizard, which never had a page) |
| — | market · **log an expense** |
| — | tower · **the book list** |

### The check before deleting, and what it caught

The condition was to check the numbers panel by panel against the page each one
replaced, because **a deleted page takes with it the only way to know whether the
panel copied it right**. It was worth it: four defects that would have gone in
without anything failing.

| what it caught | why it mattered |
| --- | --- |
| the loan rate rounded from 7.81% to 7.8% | it is the section whose reason for existing is the difference between the 7.45% advertised and the 7.81% charged; at one decimal place it shrinks to a rounding error |
| the installment reading "R$1819,931" | a raw float passing as money |
| three columns missing in rent versus buy | one of them was the **conclusion** ("Worth it?") |
| five prices missing out of seven in the purchase range | the page showed all seven |

None of these raised an error. The compiler was happy, the tests passed, and the
panel showed a wrong number with full confidence — the same failure mode this
session caught in the camera, in the kit's walls and in the levers.

A difference that **is by design** was also confirmed: with a lever switched on,
the panel diverges from the page, because the levers came to move the whole plan
and the old page didn't see them. The check was done with them switched off,
which is the right control.

## F3 · The market — the additional costs

The stall stops being finance and becomes **where the month's spending is
simulated**: buying at the market logs an expense in a month of the plan, and the
bank's shelf changes shape in front of whoever bought. The mechanism already
exists in the engine — `addEntry(month, label, value)` — and never had a shape in
the world.

| # | Task | Status |
| --- | --- | --- |
| F3.1 | The stall stays, with awning and counter, as a market | **done** |
| F3.2 | Market panel: log an expense in a month, see the effect on the tight month | **done** |
| F3.3 | Items with prices: each is a typical expense | **done in the clothing shop** — six pieces, from €15 to €180 |
| F3.4 | Buying an item logs the expense | **done** — `addEntry(month, label, −price)`, and the tightest month changes in view |
| F3.6 | **The clothing shop**: the market with another inventory. A piece that isn't bought isn't worn | **done** — three locks: the selector, `vestivel()` and the `G` jump |
| F3.5 | The affected month's jar reacts in view while buying | **dead with the jars** (see F2.2) |
| F3.7 | Stands with goods **in the world**, without opening any panel | missing |

## F4 · The tower of Alexandria — memory

The library is not a bookcase: it is a **tower**, the tallest landmark in the
village, with the fire at the top. It is where the book list lives, and it is the
face of the vector memory that already exists in the API.

| # | Task | Status |
| --- | --- | --- |
| F4.1 | The tower: stepped, balcony on the step, lighthouse at the top | **done** — 7.8 tall against 3–4 for the houses |
| F4.2 | Tower panel: the book list, with reading status and notes | **done** (local; migrates to the API) — with search, grouped by status, saving when you stop typing and confirming before deleting a note |
| F4.6 | The **2027 reading calendar** in the tower: 34 titles by month, with each one's load and the three pace rules | **done** — "year" view, `+ shelf` per title and "add the whole month" |
| F4.3 | Connect to real memory: document ingestion, chunks, embeddings | missing — the API already runs against a real database (`pnpm db:dev`) and has been exercised with `curl`: register, sign in, create and list. Ollama is missing for the vectors |
| F4.4 | Search and see **what the question reached** — hybrid recall with a face | missing |
| F4.5 | The tower's floors show the areas; the books fill them | **half done** — the books fill the balcony, three rings by reading status (`client/src/modules/lobby/livros-na-torre.ts`). The **areas** are missing: a book has no subject yet, and without a field there is no floor to show it. |

## F5 · The string board — the graph

| # | Task | Status |
| --- | --- | --- |
| F5.1 | The place: a board with pins and strings, entities and relations | missing |
| F5.2 | The chains (`chains.ts`) drawn as strings, with strength as thickness | missing |
| F5.3 | Creating a relation by dragging a string from one pin to another | missing |

## F10 · The house, the clothes and the week — December 2026

Asked for in December, and read literally as what it already was: the house is
the **fixed costs** the engine already models, and the shop is the **market**
with another inventory. The rule that governs all three:

> **Nothing is worn, bought or entered without leaving a trace in the plan. If it
> costs nothing, it doesn't go into the world.**

| # | Task | Status |
| --- | --- | --- |
| F10.1 | **The house** in the village, with fence, lantern, tree and bench | **done** |
| F10.2 | House panel: `rent2026`, `rentGrowth`, `variableCosts`, `costGrowth`, with the five years summed beside them | **done** |
| F10.3 | **The clothing shop** | **done** — see F3.6 |
| F10.4 | **The weekly wardrobe** — the only piece that needed a new engine, because finance is monthly | **done** — ISO week, and what is missing measured in variety and in repeats |
| F10.5 | The shop with **new** pieces beyond the six that exist | depends on new art |

## F11 · The shadow — the second brain with a face

The whole plan is in `docs/atlas/sombra.md`. The rule that saves it from becoming
a mascot, worth repeating here:

> **The shadow never says anything it can't cite.**

| # | What it delivers | Status |
| --- | --- | --- |
| S1 | Exists and follows the character. Doesn't speak | **done** |
| S2 | Talks about the **plan**: the negative month, the squeeze, an expense logged, the levers | **done**, with no model at all |
| S3 | Talks about the **books**: being behind, what the month asks for, what comes next | **done** |
| S4 | Talks with the **model**, through `explain`, and only what passes the verifier | F6.7 (Ollama running) |
| S5 | **Monitors**: checks on its own and only interrupts when something changed state | **done** — the numbers' signature, stored |

**S2 proved the idea, which was what it had to do.** Today, running: "The balance
goes negative in Jan 2027: −€1,804.60", with the source attached and no model in
between. If a template shadow with real facts is already useful, the rest is
improvement; if it weren't, no LLM would save it.

## F6 · Intelligence — the second brain · **the biggest gap**

This is what is missing for ATLAS to be ATLAS, and it wasn't on the previous
list. Today the system computes; it neither interprets nor explains. The cycle
drawn in the architecture is **interpret → retrieve → compute → explain**, and
only the third step is wired.

| # | Task | Depends on |
| --- | --- | --- |
| F6.1 | **Give `complete` a caller** | **done** — `POST /intelligence/explain` |
| F6.2 | **Explain** under the ADR-006 rule | **done** — and the rule is **verified**: every number in the answer has to be one of the data given, and rounding counts as inventing |
| F6.2b | Wire the "the bank explains" button in the bank panel | F6.1 (Debt 1 is cleared) |
| F6.3 | **The full cycle** in one endpoint: question → interpret → retrieve (vectors + graph + records) → compute → explain | F6.1, F6.2 (Debt 1 is cleared) |
| F6.4 | **Fact extraction**: a handwritten note becomes entities and relations in the graph, with confirmation before saving | F6.1 |
| F6.5 | **The advisor in the world**: asking from inside the bank "can I move in February?" and getting an answer with the numbers behind it | F6.3 |
| F6.9 | **The verifier outside `explain`**: the rule "every number has to be one of the data" applied to something that is no model at all | **done** — the shadow runs every template sentence through it, and it already caught a real case (the numbers inside the levers' names) |
| F6.6 | A record of each model call: question, retrieved context, answer — auditable, because an answer with no trail can't be disputed | F6.1 |
| F6.7 | Ollama actually running, with a chosen and pinned model | — |
| F6.8 | Reindex memory when the embedding model changes | missing (Debt 1 is cleared) |

## F7 · The character

| # | Task | Status |
| --- | --- | --- |
| F7.1 | The character in the world | **done, and redone three times** — it stopped being the Kenney 3D model and became **him**, in pixels. The second time was for the face: the head at ten pixels with the hair only on top left a slab of skin where no face fit. The third was from outside: drawing in code is enough for repetition and not enough for style, and the sheet he wears today came from a generator and came in through `scripts/folha_gerada.py` — 40 pixels per frame, 32 colors, the four directions aligned by the head. Aseprite still draws the other five looks, and that is why the wardrobe has two hands at once |
| F7.2 | **Character editor** | **done** — the wardrobe: six looks (hair, hat, outfit color), live switching, saved |
| F7.3 | The choice persists and goes into the layered sprite composition | **done another way** — each look is a whole sheet exported from Aseprite, not layers composed at runtime |
| F7.4 | Walk animation | **done** — four frames per direction, from the sheet |
| F7.11 | **The shadow, the creature**: 24×24, halo, body and eyes, ragged wisps so the silhouette is never a rectangle; the eight direction rows identical on purpose | **done** |
| F7.5 | The final art, after the places have a shape | F2–F5 |
| F7.6 | **CC0 3D kit for the buildings** instead of hand-made geometry | **done** — Kenney "Fantasy Town Kit", CC0 1.0, 167 GLB models |
| F7.7 | *See-through* for whatever sits between the camera and the character: at 42° the roofs hide whoever walks | **done, and it already was** — it comes from the reference (`see-through.js`, ADR 027) and covers our village because `seeThrough(lobbyRoot)` runs inside `prepareTown`, after the village is in. Checked in the world: standing south of the tower, the red roof opens a dotted circle around him. The frame is left out on purpose — it is beyond the village and never comes between the camera and anyone |
| F7.8 | The **ground** stops being the 2D atlas | **done** — a mesh with per-vertex color, taken from the kit's own palette |
| F7.10 | The **lamps** are still hand-made; the kit has `lantern.glb` | F7.6 |
| F7.9 | Roofs assembled piece by piece (`roof-gable`, `roof-corner`) instead of a scaled peak | F7.6 |

## F8 · The door — MCP

| # | Task | Depends on |
| --- | --- | --- |
| F8.1 | MCP server: the door through which an external interface talks to the second brain | — |
| F8.2 | Exposed tools: retrieve, simulate, record an event | F8.1 |

## F9 · The other domains of life

ATLAS exists to link domains. With only one, the question that justifies it —
*"the book I read in March led to what?"* — has no possible answer, because there
is nothing at the other end of the arrow.

| # | Domain | What it needs |
| --- | --- | --- |
| F9.1 | **Reading** | already starts in F4; link book → idea → decision |
| F9.2 | **Health and training** | tables, engine, place in the world |
| F9.3 | **Career and study** | the master's degree is already in finance; the non-monetary side is missing |
| F9.4 | **Projects** | what is in progress, what stalled, why |
| F9.5 | Each one follows the architecture's "how a domain is born": spec, OpenAPI, Red proven, migration, service, pure engine, place | — |

---

## Declared debt

| # | Debt | Why it is stalled |
| --- | --- | --- |
| 1 | ~~**Run the integration gate**~~ | **paid on 8 Dec 2026.** The six suites ran in full — 102 tests, green — on PostgreSQL in WebAssembly (`pnpm test:integration:pglite`), in memory, with no Docker, no network and no privileges. The `test-target.ts` guard was not touched: port 55432 and the database name hold for both paths. The first run found three real defects — conflicts coming out as 500, a truncated chain claiming it had ended, and zero chunks in every document — and it is all in `api/docs/testing.md` |
| 2 | Migrate the plan from `localStorage` to the API | no longer stalled: 1 is cleared |
| 3 | Migrate the book list from `localStorage` to the API | no longer stalled: 1 is cleared |
| 4 | The figure's shadow reads badly next to a lamp | a joint decision with the art |

**Debt 1 was the heaviest and no longer exists.** What it taught stays here: it
sat for weeks waiting for a machine, and the sentence that closed it was "when
Docker comes back". Waiting for a machine is not a plan. When the Docker-free path
was written, the first run returned three defects that had been in the code since
the day it was written — proof that *typed and reviewed* is not *executed*.

Debts 2 and 3 depended on this one and are no longer blocked.

---

## The order I recommend

Rewritten in December 2026, after three of the four previous lines were done.

1. **F6.7, and right after it S4** — get Ollama running with a chosen and pinned
   model, and let the shadow talk to it. It is the only step missing for the
   cycle **interpret → retrieve → compute → explain** to be wired end to end, and
   the lock that makes it safe is already in place and tested: the verifier
   refuses any sentence with a number it wasn't given. It is also independent of
   Docker.
2. **F4.3–F4.4** — memory with a face. Debt 1 is cleared, the API runs against a
   real database with one command, and this is what was behind both: it gives the
   other end of the arrow to the question that justifies the project. Ingestion
   needs Ollama for the vectors; the book list and the notes need no model at all
   and can migrate now.
3. **Debts 2 and 3** — the plan and the book list leaving `localStorage` for the
   API. They were waiting for the gate and the gate runs now.
4. **The three pieces the wardrobe is missing** — the beret, the top hat and the
   short hair change the shape and not the color, and that is why they are the
   only ones left from Aseprite's hand while the three outfits already come from
   the generated sheet. Side by side in the shop window, you can see it.
