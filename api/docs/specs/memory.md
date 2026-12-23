# Spec — documents and vector memory

## Purpose

Magrathea exists to answer *"the book I read in March led to what?"*. The graph
slice can hold the chain once someone draws it. This slice is how the system
finds things nobody drew: a question in words, matched against everything the
user ever wrote down.

It builds four things: the chunker, the model boundary, the `documents` and
`chunks` tables, and the two operations — ingest and search.

## The model boundary comes first

ADR-007 fixes it: a domain module never imports a vendor SDK, it talks to
`LanguageModel`, with two operations.

```ts
export interface LanguageModel {
  complete(prompt: Prompt, options?: CompleteOptions): Promise<string>;
  embed(texts: string[]): Promise<{ vectors: number[][]; model: string }>;
}
```

Two, and not three. Every operation added is a tether to whichever provider
inspired it — streaming, function calling, a vision message shape. The two that
exist are the two every provider has.

The model is injected the same way the database is: `createApp({ languageModel })`
stores it in `app.locals`, and `languageModelFor(req)` falls back to a lazy
process-wide instance built from `OLLAMA_URL` and `EMBEDDING_MODEL`. Without
those, it throws — so a test that creates the app with no model can prove that a
code path never reached the model, exactly as the no-database tests do.

### The pairing hazard

`embed(texts)` returns `vectors`. The naive consumer does
`texts.map((text, i) => ({ text, vector: vectors[i] }))`, and that is where a
whole memory can go wrong in a way nobody ever sees:

- If the provider returns **fewer** vectors than texts, the last chunks pair
  with `undefined` and the insert fails — noisy, survivable.
- If it returns them **in a different order**, every chunk gets someone else's
  vector. Nothing fails. Search keeps returning results, ranked confidently,
  and permanently wrong. The embeddings are immutable once written, so the
  damage outlives the deployment that caused it.

Two defences, because the second cannot be checked:

1. `assertEmbedding(result, expected)` verifies the count, the dimension
   (`768`) and that every component is finite, **before** anything is paired.
2. The Ollama adapter embeds **one text per request**. Order stops being
   something to trust and becomes structural: there is no batch whose order
   could be shuffled. It costs a round trip per chunk, and that is the right
   trade for a failure that is invisible and permanent.

### Why `chunks.model` is a predicate, not a note

Vectors from different models are not comparable. `architecture.md` already
says the column exists for that reason; this slice adds the part that makes the
column do work: **search filters on it.**

Without the filter, changing `EMBEDDING_MODEL` corrupts retrieval silently —
results still appear, ranked, and plausible, because cosine distance between
two unrelated vector spaces is a number like any other. With the filter, the
old chunks simply stop being found, which is visible: the result count drops and
re-ingestion is the obvious fix.

## Data

```sql
create extension if not exists vector;

create table documents (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  entity_id     uuid references entities(id) on delete set null,
  title         text not null,
  source        text not null,
  content       text not null,
  content_hash  text not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint documents_content_unique unique (user_id, content_hash)
);

create table chunks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id) on delete cascade,
  document_id  uuid not null references documents(id) on delete cascade,
  position     integer not null,
  content      text not null,
  embedding    vector(768) not null,
  model        text not null,
  created_at   timestamptz not null default now(),
  constraint chunks_position_unique unique (document_id, position)
);
create index chunks_embedding_idx on chunks using hnsw (embedding vector_cosine_ops);
```

`entity_id` with `on delete set null`, not `cascade`: deleting the book should
not delete the notes about it. It is the join between this slice and the graph —
a document can hang off the entity it is about, and then a chain through that
entity has text to show.

`documents_content_unique` on `(user_id, content_hash)` makes ingesting the
same text twice a 409 instead of a second set of embeddings. Re-embedding is
the expensive operation in the system; paying for it twice for the same bytes
is the easiest waste to avoid and the hardest to notice.

The hash is over the **normalised** content — the same normalisation the chunker
applies — so a paste that differs only in line endings is the same document.

### The test image changes

`pgvector` is an extension, and `postgres:16.4-alpine` does not ship it. The
compose service moves to `pgvector/pgvector:pg16`, and the migration creates the
extension. `drizzle-kit` does not emit `create extension`, so that line is added
to the generated file by hand — noted here because a silently missing extension
fails at the first `vector` column with an error that reads like a syntax
problem.

## The chunker

`shared/memory/chunk.ts`, pure.

```ts
chunkDocument(text: string, options?: ChunkOptions): Chunk[]
```

Target 1200 characters, overlap 200.

### Overlap exists to repair a cut

The rule, stated as a rule because it is the only non-obvious part:
**there is no overlap where nothing was cut.**

A blank line is a real boundary — the author put it there. Chunks that fall on
paragraph boundaries lose nothing, so repeating text across them would only
dilute both embeddings and inflate storage.

An oversized paragraph has to be cut somewhere, and the cut lands mid-sentence
or mid-clause. There, the sentence is damaged in both pieces: a query matching
it finds neither. The overlap means at least one piece contains it whole.

So: paragraphs are packed into chunks up to the target, joined with a blank
line, with no overlap. A paragraph longer than the target is cut into pieces
that **do** overlap, and those pieces are never packed with their neighbours —
a piece is already a full chunk's worth.

### Where the cut lands

Within the last 30% of the window, in order of preference: a sentence end
(`.`, `!`, `?` followed by space or newline), then a word boundary, then the
hard limit. A hard cut is a last resort and happens only for text with no
spaces in 1200 characters, which is not prose.

### Bounds

Empty or whitespace-only text gives `[]`, not one empty chunk. Positions are
0-based and contiguous. The document size limit lives at the HTTP boundary
(`content` max 200 000 characters, about 170 chunks), not in the engine: a
bound at the edge is a 400 the caller can read, a bound in the engine is a
truncated document nobody is told about.

## Operations

| Operation | Classification |
| --- | --- |
| `POST /api/v1/documents` | protected |
| `GET /api/v1/documents` | protected |
| `GET /api/v1/documents/{id}` | protected |
| `DELETE /api/v1/documents/{id}` | protected |
| `GET /api/v1/memory/search` | protected |

`POST /documents` consumes `{ title, source, content, entityId? }` and returns
201 with the document and the number of chunks written. The content is **not**
echoed back in the list projection — a listing of twenty documents of 200 000
characters is not a page, it is a download.

`GET /memory/search` accepts `q` (1–1000 characters) and `limit` (1–50, default
10) and returns `{ query, model, results }`, each result carrying the chunk, its
document and the similarity. `model` is in the response because a result set
only means something relative to the space it was ranked in.

### Order of operations on ingest

```
chunk  →  embed  →  transaction { insert document, insert chunks }
```

The embedding call is outside the transaction, and that is not an optimisation.
`architecture.md` states it: a transaction cannot have an HTTP request inside
it. A model that takes four seconds per chunk would hold row locks for the
length of the whole document, and a model that hangs would hold them until the
pool gave up.

The document and its chunks go in together, in one transaction, because a
document with no chunks is invisible to search while looking perfectly healthy
in the listing — the worst of both states.

## Failure guarantees

| Condition | Status | Code |
| --- | --- | --- |
| No session | 401 | `UNAUTHORIZED` |
| Body or query fails Zod | 400 | `VALIDATION_ERROR` |
| `content` empty after trimming | 400 | `VALIDATION_ERROR` |
| `entityId` absent or owned by someone else | 404 | `NOT_FOUND` |
| Same content already ingested | 409 | `CONFLICT` |
| Document absent or owned by someone else | 404 | `NOT_FOUND` |
| Model unreachable, or wrong dimension or count | 500 | `INTERNAL_ERROR` |

A model that answers with the wrong shape is a 500 and not a 400: the caller
did nothing wrong, and pretending otherwise would send them to fix their own
request.

## Scenarios

### Chunker (`shared/memory/chunk.test.ts`, pure)

| # | Given | Then |
| --- | --- | --- |
| CK-01 | empty or whitespace text | `[]` |
| CK-02 | one short paragraph | one chunk, the text trimmed |
| CK-03 | three short paragraphs | one chunk, joined by a blank line |
| CK-04 | paragraphs totalling over the target | several chunks, each ≤ target |
| CK-05 | chunks that fall on paragraph boundaries | no repeated text between them |
| CK-06 | a paragraph longer than the target | several pieces, each ≤ target |
| CK-07 | those pieces | consecutive pieces share about `overlap` characters |
| CK-08 | a long paragraph with sentences | the cut lands at a sentence end |
| CK-09 | a long paragraph with no sentence ends | the cut lands at a word boundary |
| CK-10 | 1200 characters with no spaces | a hard cut, and no infinite loop |
| CK-11 | `\r\n` line endings | normalised; the same result as `\n` |
| CK-12 | any input | positions are 0-based and contiguous |
| CK-13 | the same input twice | identical output |
| CK-14 | no chunk | is empty or whitespace-only |
| CK-15 | every chunk | together they contain all the original words |

CK-15 is the one that matters: a chunker that loses a paragraph produces a
memory with a hole in it, and the hole is invisible — search simply never
returns that text, and there is nothing to compare against.

### Model boundary (`language-model.spec.ts`, no network)

| # | Given | Then |
| --- | --- | --- |
| LM-01 | a result with the right count and dimension | passes |
| LM-02 | fewer vectors than texts | throws, naming both counts |
| LM-03 | more vectors than texts | throws |
| LM-04 | a vector of 1024 components | throws, naming the dimension |
| LM-05 | a vector containing `NaN` | throws |
| LM-06 | the Ollama adapter embedding three texts | three requests, one per text, in order |
| LM-07 | the adapter's request body | carries the configured model and the text |
| LM-08 | a non-200 from Ollama | throws with the status in the message |
| LM-09 | a response with no `embedding` field | throws |
| LM-10 | `complete` | posts to `/api/generate` with `stream: false` |

LM-06 is the structural defence: one request per text means there is no batch
whose order could be shuffled.

### Endpoints (`memory.int.spec.ts`, PostgreSQL in Docker + a fake model)

| # | Given | When | Then |
| --- | --- | --- | --- |
| MM-01 | a session | `POST /documents` | 201, the chunk count, and the rows written |
| MM-02 | the same content again | `POST /documents` | 409, and no second set of chunks |
| MM-03 | the same content with different line endings | `POST /documents` | 409 — the hash is over normalised text |
| MM-04 | an `entityId` of another owner | `POST /documents` | 404, and nothing written |
| MM-05 | an own `entityId` | `POST /documents` | 201 and the link stored |
| MM-06 | a model that returns the wrong count | `POST /documents` | 500, and **no** document row |
| MM-07 | documents of two owners | `GET /documents` | only the actor's |
| MM-08 | a document | `GET /documents` | the content is not in the list projection |
| MM-09 | a document of another owner | `GET /documents/{id}` | 404 |
| MM-10 | a document | `DELETE /documents/{id}` | 204, and its chunks gone |
| MM-11 | a document linked to an entity, entity deleted | — | the document survives with a null link |
| MM-12 | chunks of two documents | `GET /memory/search` | ordered by similarity |
| MM-13 | chunks written by another model | `GET /memory/search` | not returned |
| MM-14 | chunks of another owner | `GET /memory/search` | not returned |
| MM-15 | no session | either operation | 401 |

MM-06 is the transaction boundary: the embedding fails after the chunking and
before the write, and the correct outcome is nothing at all in the database.

MM-13 is the `model` predicate. Without it the test passes anyway — which is
exactly why it is written down.

## Out of scope

Retrieval that combines similarity with the relation graph. The pieces now
exist on both sides, and joining them is its own slice with its own ranking
question — what a hop through a relation is worth against a cosine point.

Re-embedding on a model change, document updates (a new version is a new
document today), file and URL ingestion, and `complete` having any caller.
`complete` ships with the interface because the interface is the ADR, but
nothing in this slice interprets or explains anything.
