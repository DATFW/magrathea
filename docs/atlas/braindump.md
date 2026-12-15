# Brain dump — what ATLAS is, and why

This document is cited in [`README.md`](README.md) as the **source of truth for
architecture and principles**: where the PRD and the brain dump disagree, the
brain dump wins. For months it was an authority nobody in the repository could
read. Now it is written down.

What is here is the **intent**. The *how* is in
[`architecture.md`](architecture.md), the *why of each trade* is in
[`decisions.md`](decisions.md), and the *state of every slice* is in
[`tarefas.md`](tarefas.md).

---

## The invitation, in the author's words

Originally written in Portuguese, translated here:

> The idea is a little absurd and ambitious haha. I don't know if we'll manage
> to turn all of this into a product, but the idea is to build an application
> (app and web) that works like a kind of game. That game will be connected to
> your Second Brain, which will gather information from your WhatsApp,
> Instagram, LinkedIn, files, folders and anything else you want to give it as
> context. With that information it will create a virtual world that represents
> your life. The idea is to be able to plan, rehearse situations and manage
> different aspects of your life in a more enjoyable way. For example: picking
> your clothes for the week, simulating expenses and financial decisions,
> rehearsing a job interview, organising your routine, planning goals and
> trying out different scenarios before making decisions in real life.
> Basically, a kind of simulator of your own life haha. A muse .. TUNED UP

Nothing in this repository contradicts that paragraph. What the repository adds
is the part the paragraph does not say: **what has to be true for this not to
be a toy.**

---

## Three layers, and the order is the argument

ATLAS is not a game with a database behind it. It is three layers, and each one
only makes sense because of the one below it.

| | Layer | What it does |
| --- | --- | --- |
| 1 | **The Brain** | takes in what you give it, and turns it into facts that are linked to each other |
| 2 | **The World** | is *shaped by* those facts, and is where you see them |
| 3 | **The Rehearsal** | lets you try a decision inside the world before you make it outside |

Read it from the bottom and it is a dashboard with scenery. Read it from the
top and it is what the invitation describes. **The brain comes first. The world
is its projection. The rehearsal is what the projection is for.**

Most of this document is about layer 1, because layer 1 is what makes 2 and 3
honest, and because it is the layer the earlier version of this document failed
to describe at all.

---

## Layer 1 · The Second Brain

### What goes in

Whatever you choose to give it. The invitation names WhatsApp, Instagram,
LinkedIn, files and folders; the design assumes the list keeps growing, so
nothing in the system knows the name of a source.

Each connector's only job is to turn its source into **documents**: a text, a
timestamp, and where it came from. A WhatsApp export is thousands of documents.
A folder of PDFs is one per file. A LinkedIn profile is one document per role.
Below that line, the system does not care which app the text came from — and
that is deliberate: a brain that special-cases Instagram is a brain that breaks
when Instagram changes its export format.

> **Status:** the document pipeline is built and exercised. **No connector
> exists yet.** Today a document arrives through `POST /documents`, by hand.
> This is the single largest gap between the invitation and the repository.

### What it becomes

Three shapes, and they are three because they answer three different questions:

| Shape | Table | The question it answers |
| --- | --- | --- |
| **Chunks with vectors** | `documents`, `chunks` | *what did I say about this?* — meaning, not keywords |
| **Entities and relations** | `entities`, `relations` | *what is connected to what, and how strongly?* |
| **Events** | `plan_events` | *what happened, in what order, and what did I believe at the time?* |

A document is split into chunks, each chunk gets a vector from a local model,
and the vector records **which model made it** — because vectors from different
models are not comparable, and a search that mixes them answers confidently and
wrongly.

Entities are the nouns of your life: a book, a project, an investment, a person,
a job. Relations are the edges between them, each with a strength. That is a
graph, and it lives inside Postgres rather than in a graph database, for reasons
in [ADR-002](decisions.md).

### What comes out

One route, and it is the reason the whole thing exists:

```
GET /memory/recall
```

The vector search finds the door in — the chunk that actually talks about what
you asked. The graph says where that door led. The ranking is
`similarity × strength × 0.7^hops`, and the `0.7` is a named calibration with
two tests holding it in place.

That is the difference between a search box and a brain. A search box gives you
the note you wrote. This gives you the note, and then the project it funded, and
then the study that came out of the project.

### The privacy stake, which is not a footnote

A system holding your WhatsApp is the most sensitive thing a person can build
about themselves. Sending it to someone else's cloud does not merely risk your
privacy — it ruins the product, because the thing only works if you are willing
to feed it everything.

So the model boundary is **two operations** (`embed`, `complete`) behind one
interface, and the adapter that exists runs Ollama on your own machine. The
address has no default in the code, on purpose: an assumed `localhost` is how a
test ends up talking to whatever happens to be listening on that port. Swapping
models is swapping an adapter. See [ADR-007](decisions.md).

**The connectors are the slice with the most privacy decisions still open**, and
none of them should be taken quietly: what gets stored versus what gets read and
discarded, what a person can delete and what that deletion cascades to, and what
happens to the other people who appear in your WhatsApp and never agreed to
anything.

---

## Layer 2 · The world is shaped by the brain

This is the sentence the invitation makes and the system has to earn:

> **With that information it will create a virtual world that represents your
> life.**

Concretely, that means the world is a **projection of the brain, not an
illustration of it**. Four things follow, and all four are design commitments,
not decoration:

1. **Which places exist comes from which domains have facts.** No books, no
   tower. Ingest your LinkedIn and a workplace has a reason to appear. A place
   that exists regardless of your data is set dressing.
2. **What is inside a place comes from the facts in that domain.** The bank
   holds your plan because the plan is there; the library's shelves hold your
   books because your books are there.
3. **How a place looks comes from the state of that domain.** Fullness, wear,
   light. A domain you have not touched in six months should look like it.
4. **Everything in the world traces back to a fact.** If you can see it, you can
   ask what it came from, and the answer is a document, an entity or an event —
   never a decoration someone placed because the corner looked empty.

> **Status:** two parts of the world are already projections, and they are the
> proof the idea works. The books on the tower's balcony are drawn from the
> reading list — add a book and a spine appears. The shadow speaks from the
> plan and from the calendar. **Everything else is hand-placed.** The five
> buildings sit at coordinates someone typed.

### The rule that keeps a world from becoming a dashboard

A data-driven world can still be a chart in costume. The line is this:

> **The world shows the thing, not the measurement of the thing.**

A book spine *is* a book. A shelf of 66 jars, one per month of the plan, is a
measurement of a month wearing an object's clothes — a bar chart, rotated. That
shelf was built twice, removed twice, and refused the third time; the code is
gone and a headstone explaining why sits in
[`village.ts`](../../client/src/modules/lobby/village.ts).

The matching rule for the façade:

> **The façade is not where the numbers live. The façade says there is a bank
> here; you go inside to see them.**

See [ADR-009](decisions.md) and [`lobby.md`](lobby.md).

### Why a world at all, rather than a panel

The same information, told two ways, is not the same information.

A financial panel requires you to decide to *go and look*. A place you walk
through hands you the information **on your way to something else** — and that
is the only format anyone uses for five years straight. The plan's horizon is
66 months. No dashboard survives 66 months of voluntary visits.

---

## Layer 3 · Rehearsal

Planning is what every app offers. Rehearsing is the part that needs the other
two layers to exist.

A rehearsal is a decision run against your own facts, before you make it: defer
this payment and watch the next 66 months rearrange; take the loan in the other
currency and see what the instalment actually implies; move in December instead
of February; sit the interview and have it pushed back on using what your own
documents say about you.

The financial half is built — 66 months, 18 scenarios, reconciliation against
the real statement, and a decision assistant that answers with **consequences,
not advice**: three options, each with its number. The conversational half, the
interview, is not: it is the simulation module, and it is still a folder in a
diagram.

What a rehearsal is not allowed to be is a guess dressed as a projection, which
is why the next section exists.

---

## The question that justifies all of it

Not *"how much did I spend on books?"* — that is a report, and any spreadsheet
does it.

It is **"the book I read in March led to what?"**

The difference is not interface, it is structure. The first is a table lookup.
The second is a traversal: book → note → project → study → promotion →
investment. A system that stores facts per domain never answers it, however
good the screen looks.

That is why the core is `entities` + `relations` rather than a set of
independent modules, and why retrieval is hybrid rather than a search box.

---

## The four principles the code already enforces

These are not document aspirations. Each has tests holding it, and breaking any
of them shows up red.

### 1 · Deterministic calculation; the model interprets and explains

An LLM does not add up money. The financial engine is pure, lives in
`shared/finance/`, and runs with no network and no database.

### 2 · Every number in an answer must be one of the numbers it was given

This usually lives as a sentence in a prompt, and a sentence in a prompt
guarantees nothing. Here it is **verified**: an answer containing an invented
number returns 502 with the list of invented numbers and **is not delivered**.
Rounding counts as inventing — given the fact `2,417 €`, the phrase "about
2,400 €" uses a number nobody provided, so it never leaves.

`shared/intelligence/explain.ts`.

### 3 · Nothing it cannot cite

The same rule applied to the character that follows you. The shadow never says
anything without the source beside it, and never says *"you're doing fine"* —
that is the difference between a companion and a mascot. It works today with no
model at all, from templates and real facts, and that is the proof the idea
holds.

[`sombra.md`](sombra.md).

### 4 · Local-first, because of what layer 1 holds

Covered above, and it is the premise rather than a preference.

---

## Scope

### Reach

| | |
| --- | --- |
| **Platforms** | web and a mobile app. One world, two ways in |
| **Sources** | anything that can become text with a date: chat exports, social exports, documents, folders. The list is open by design |
| **Domains** | money, reading, wardrobe, routine, goals, career, the people around you. A domain joins by adding facts, not by adding an app |
| **Depth** | one person, deeply. A 66-month horizon, and a graph that keeps every hop |
| **Where it runs** | your machine. The model is local, the database is local, the data never needs to leave |

### Where it stops

| Not | Why |
| --- | --- |
| A task manager | it does not store what to do; it stores what happened and what that pulled along |
| A Notion | there, context is written by you and read by you; here it accumulates and is queryable |
| An adviser | it gives consequences, not recommendations |
| A social network | your data is yours; there is nothing to share, and network code in the reference client is switched off on purpose |
| Microservices | one user, not traffic — [ADR-001](decisions.md) |

---

## Where ambition ends and the built thing begins

The invitation describes the destination. This is today:

| From the invitation | State |
| --- | --- |
| "simulating expenses and financial decisions" | **built** — 66 months, 18 scenarios, reconciliation against the statement |
| "picking your clothes for the week" | **built** — a weekly wardrobe, and what you lack has a price in the shop |
| "a virtual world that represents your life" | **built as a place** — a village, five locations, a character, a shadow. Two parts of it are projections of real data; the rest is hand-placed |
| "your Second Brain" | **built as a core** — documents, chunks, vectors, entities, relations, and hybrid recall. Exercised only against a deterministic model so far |
| "gather information from your WhatsApp, Instagram, LinkedIn" | **not started.** The pipeline accepts documents; nothing yet brings them |
| "organising your routine, planning goals" | the engine exists as an entity graph; the interface does not |
| "rehearsing a job interview" | nothing. The simulation module is a folder in a diagram |

Order matters and lives in [`tarefas.md`](tarefas.md). The rule that governs it:
**nothing enters the world before the number it shows has been proven**, because
a world that shows a wrong number confidently is worse than an empty one.

---

## Where the project lives

[`github.com/DATFW`](https://github.com/DATFW).

Read [`sdd.md`](sdd.md) next: it is the system's spec — actors, data, contract,
failure guarantees, numbered scenarios, and how work gets done here.
