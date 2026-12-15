# Spec — recall: similarity and graph together

## Purpose

This is the question the whole system was built for:

> *"the book I read in March led to what?"*

Neither half answers it alone. Vector search finds the note about the book but
knows nothing of the project it funded. The graph holds book → note → project →
promotion → investment but needs someone to name the book first, by its id.

Recall joins them: **a question in words finds the entry point, and the graph
says where it went.**

## The ranking question

Combining the halves forces one decision that cannot be dodged: **how much is a
hop through a relation worth against a point of cosine similarity?**

Written down, with the number and the reason.

```
score = similarity × strength × HOP_DECAY^hops
```

- `similarity` ∈ [0, 1] — how well the seed chunk matched the question.
- `strength` ∈ [0, 1] — the product of the chain's edge weights, from the
  graph engine.
- `HOP_DECAY = 0.7`, applied once per hop — the first one included.

### Why decay at all, when strength already exists

Because strength does not fall with distance. A five-hop chain of edges all
weighted `1` has strength `1`, identical to a one-hop chain — so without decay,
something five relations away would rank equal to something directly linked,
purely because nobody lowered a weight. Weight is *confidence in an edge*;
decay is *distance costing something*. They are different quantities and both
are needed.

### Why 0.7

It is a calibration, so it is stated as one: **one hop costs about the
difference between a strong match and a mediocre one.**

| Path | Score |
| --- | --- |
| direct match, similarity 0.5 | 0.50 |
| 1.0 match → 1 hop | 0.70 |
| 1.0 match → 2 hops | 0.49 |
| 1.0 match → 3 hops | 0.34 |

So a perfect match two hops away lands just under a mediocre direct match, and
by three hops it is clearly below. That is the intended behaviour: the graph
extends reach without letting distant things crowd out what the question
actually matched.

0.7 is a constant with a name, in `shared/memory/recall.ts`, not a number
buried in a sort comparator.

### An entity reached by several paths takes the best one, not the sum

Summing rewards whatever is densely connected, regardless of relevance — it is
exactly how a hub ends up at the top of every result, and the symptom reads
like a ranking bug of unknown origin. Summing is also unbounded, which breaks
comparability with similarity.

Max keeps the meaning: the question is *what did this lead to*, and two weak
paths to the same place are not better evidence than one strong path. They are
the same place.

The best path is kept and returned as `via`, so every result can say why it is
there.

## The engine

`shared/memory/recall.ts`, pure. No database, no model.

```ts
rankRecall(seeds: RecallSeed[], chains: EntityChains[], options?): Reached[]
```

The database does retrieval and reachability; the engine does the combination
and the ranking. Same split as the graph slice, for the same reason: the part
that has to be provable is the arithmetic, and it is provable without Docker.

Rules:

| Rule | Behaviour |
| --- | --- |
| Every step of a chain is a result | "led to what" includes what is on the way, not only the end |
| A seed with no entity | contributes matches, reaches nothing |
| A seed entity with no chains | reaches nothing; the seed is still a match |
| The seed entity itself | is never a result — it is the question, not the answer |
| Several seeds reaching one entity | the best score wins, `via` names that path |
| Ordering | score descending, then fewer hops, then entity id |
| Zero-weight edge on the path | score 0, ranked last, still returned |
| Cap | `limit` results after ranking |

The seed entity being excluded is worth stating: a note about the book is what
matched, so returning the book as a discovery is circular. It appears in
`matches`, which is where it belongs.

## The endpoint

`GET /api/v1/memory/recall`, protected.

Query: `q` (1–1000), `depth` (1–5, default 3), `limit` (1–50, default 10),
`seeds` (1–20, default 5).

```json
{
  "query": "o livro de março",
  "model": "nomic-embed-text",
  "matches": [{ "similarity": 0.81, "chunk": {...}, "document": {...} }],
  "reached": [
    {
      "score": 0.57,
      "hops": 2,
      "entity": { "id": "...", "kind": "investment", "title": "..." },
      "via": {
        "seedEntity": { "id": "...", "kind": "book", "title": "Dune" },
        "similarity": 0.81,
        "strength": 1,
        "steps": [{ "kind": "inspired", "weight": 1, "entity": {...} }]
      }
    }
  ]
}
```

`matches` is the vector half, unchanged from `/memory/search`. `reached` is
what the graph added. Keeping them separate is deliberate: merging them into
one list would need a score that compares "a chunk of text" with "an entity",
and those are not the same kind of answer.

### One query for the reachability of every seed

The naive shape is one recursive CTE per seed entity — up to twenty round trips
for one question. The repository instead anchors on `source_id = any($roots)`
and carries the root through the recursion, so every seed's reachable edges
come back in one query and are split by root in the application.

Carrying the root is what makes it one query rather than a union of twenty:
without it, the result says which edges are reachable but not from where, and
the chains cannot be built.

## Failure guarantees

| Condition | Status | Code |
| --- | --- | --- |
| No session | 401 | `UNAUTHORIZED` |
| `q` missing or empty, `depth` outside 1–5 | 400 | `VALIDATION_ERROR` |
| Nothing matches | 200 | empty `matches` and `reached` |
| Matches with no linked entity | 200 | `matches` filled, `reached` empty |
| Model unreachable | 500 | `INTERNAL_ERROR` |

An empty result is a 200. "I found nothing" is an answer to the question, not a
failure of the request.

## Scenarios

### Engine (`shared/memory/recall.test.ts`, pure)

| # | Given | Then |
| --- | --- | --- |
| RC-01 | no seeds | `[]` |
| RC-02 | a seed with no entity | `[]`, and no crash |
| RC-03 | a seed entity with no chains | `[]` |
| RC-04 | similarity 1, one hop, weight 1 | score 0.7 |
| RC-05 | similarity 1, two hops, weights 1 | score 0.49 |
| RC-06 | similarity 0.5, one hop | score 0.35 |
| RC-07 | a chain with weights 0.5 and 0.5 | strength 0.25 enters the product |
| RC-08 | a direct 0.5 match vs a 1.0 match two hops away | the direct one ranks first |
| RC-09 | a 1.0 match one hop away vs a 0.5 direct match | the hop ranks first |
| RC-10 | one entity reached by two seeds | one result, the better score, `via` naming that path |
| RC-11 | the same entity by a 3-hop and a 1-hop path | the 1-hop score, not the sum |
| RC-12 | the seed entity appearing in its own chain | not a result |
| RC-13 | a chain through a 0-weight edge | score 0, ranked last, still present |
| RC-14 | `limit` | applied after ranking, not before |
| RC-15 | every result | carries `hops`, `strength` and the steps of the best path |
| RC-16 | the same input in a different order | identical output |
| RC-17 | `HOP_DECAY` | is a named constant, and 0.7 |

RC-08 and RC-09 are the calibration, pinned as tests. If someone changes
`HOP_DECAY`, those two fail and tell them what the number meant.

### Endpoint (`recall.int.spec.ts`, PostgreSQL + fake model)

| # | Given | When | Then |
| --- | --- | --- | --- |
| RE-01 | a document linked to an entity, the entity linked onward | `GET /memory/recall` | the far entity in `reached` |
| RE-02 | a document with no entity | recall | `matches` filled, `reached` empty |
| RE-03 | a chain longer than `depth` | recall | cut at `depth` |
| RE-04 | entities of another owner | recall | not reached |
| RE-05 | chunks of another model | recall | neither matched nor reached |
| RE-06 | two seeds reaching one entity | recall | one result |
| RE-07 | no session | recall | 401 |
| RE-08 | nothing matching | recall | 200 with two empty lists |

RE-04 is the one that justifies the `userId` in the recursive part of the CTE,
not only in the anchor — the same hole the graph slice tested, now reachable
through a different door.

## Out of scope

Explaining the result in words. `complete` exists on the interface and still has
no caller; the step after this one is the MCP server, which hands these results
to a model that does the explaining — and it is worth more now that recall
returns a chain and not only a paragraph.
