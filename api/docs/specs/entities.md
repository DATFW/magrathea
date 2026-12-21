# Spec — entities and relations

## Purpose

Magrathea exists to answer *"the book I read in March led to what?"*. That question
is not a lookup, it is a traversal: book → note → project → study → promotion →
investment. Nothing in the system can hold that chain today. The finance module
stores one domain's facts; there is no place to put a book, and no way to say
that the book funded anything.

This slice builds the common core from
[`architecture.md`](../../../docs/atlas/architecture.md): `entities` (identity,
owner, kind, title) and `relations` (a directed, weighted edge between two
entities of the same owner), plus the depth-limited traversal that turns edges
into chains.

It deliberately does **not** build per-domain tables (`books`, `investments`).
The core is what lets domains be linked without knowing each other; the
per-domain tables are what let a domain demand its own columns, and each one
arrives with its own domain. ADR-005.

## Actors and permissions

| Operation | Classification |
| --- | --- |
| `POST /api/v1/entities` | protected |
| `GET /api/v1/entities` | protected |
| `GET /api/v1/entities/{id}` | protected |
| `PATCH /api/v1/entities/{id}` | protected |
| `DELETE /api/v1/entities/{id}` | protected |
| `POST /api/v1/relations` | protected |
| `DELETE /api/v1/relations/{id}` | protected |
| `GET /api/v1/entities/{id}/relations` | protected |
| `GET /api/v1/entities/{id}/chains` | protected |

There is one classification only: everything belongs to someone. The actor is
the session owner resolved by `requireSession`, and `userId` enters every
predicate, read and write.

**An entity of another owner is 404, never 403.** A 403 confirms that the id
exists, which is exactly the fact an unauthorised caller is probing for. The
same rule applies to a relation whose endpoint belongs to someone else: the
answer is "entity not found", not "forbidden".

## Scope

In scope: creating, listing, reading, retitling and deleting an entity;
creating and deleting a relation; listing an entity's edges; walking the graph
outward with a depth limit and a strength per chain.

Out of scope: per-domain tables, vector memory and `chunks` (its own slice),
document ingestion, the `LanguageModel` interface, undirected relations,
relations between entities of different owners (which the design forbids
outright), and editing a relation — a wrong edge is deleted and recreated,
because its identity *is* the triple `(source, target, kind)`.

## Data model

```sql
create table entities (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  kind        text not null,
  title       text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index entities_user_kind_idx on entities (user_id, kind);
create index entities_user_created_idx on entities (user_id, created_at desc, id desc);

create table relations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  source_id   uuid not null references entities(id) on delete cascade,
  target_id   uuid not null references entities(id) on delete cascade,
  kind        text not null,
  weight      real not null default 1,
  created_at  timestamptz not null default now(),
  constraint relations_edge_unique unique (source_id, target_id, kind),
  constraint relations_no_self check (source_id <> target_id),
  constraint relations_weight_range check (weight >= 0 and weight <= 1)
);
create index relations_source_idx on relations (user_id, source_id);
create index relations_target_idx on relations (user_id, target_id);
```

Three constraints carry rules that the application also enforces, on purpose.
Zod gives the caller a 400 with a readable message; the constraint is what
survives a second code path, a migration script or a direct `psql` session. A
rule that lives only in the application is a rule that holds until someone
writes a second writer.

`entities_user_created_idx` exists because the listing is keyset-paginated on
`(created_at desc, id desc)` — without the index the page cost grows with the
table.

### kind and title

`kind` is a slug: `^[a-z][a-z0-9-]*$`, 1–40 characters. It is not an enum,
because the point of the core is to accept a domain that does not exist yet.
It is not free text either: `Book`, `book` and `books ` would be three kinds
that mean one, and the drift is silent — the listing filter simply stops
matching.

`title` is trimmed, 1–200 characters. Deliberately the only descriptive column:
anything richer belongs to a per-domain table, and a `description` here would
become the place where every domain dumps what it could not model.

### weight

`weight` is attenuation in `[0, 1]`, defaulting to `1`. A chain's strength is
the **product** of its edges' weights, so a weak link weakens everything
downstream of it — which is the behaviour the question needs: a 0.2 hunch five
hops back should not read as evidence.

`0` is legal and means the edge is recorded but carries nothing: every chain
through it has strength 0. That is a disabled edge, not a deleted one.

### Mutability

An entity is current state, so `PATCH` and `DELETE` exist. This does not
contradict the event rule — *facts* are immutable and a correction is a new
event; `entities` is a registry of things, not a log of what happened to them.
Only `title` is patchable: changing `kind` would reclassify a row that other
domains may already point at, and that is a new entity, not an edit.

`DELETE` on an entity cascades to its relations, in both directions. This is
the one destructive operation in the slice and the one most worth a test: an
orphan edge whose endpoint is gone would make every traversal through it fail
on a missing row.

## Request and response

`POST /entities` consumes `{ kind, title }` and returns 201 with the entity.
`PATCH /entities/{id}` consumes `{ title }` and returns 200. `DELETE` returns
204.

`GET /entities` accepts `kind` (optional filter), `limit` (1–200, default 50)
and `cursor`, and returns `{ items, nextCursor }` ordered by `createdAt`
descending, `id` descending as the tie-break. The cursor is opaque:
base64url of `<iso instant>|<uuid>`. A malformed cursor is a 400 — decoding it
into "start from the beginning" would silently serve the wrong page.

`POST /relations` consumes `{ sourceId, targetId, kind, weight? }` and returns
201 with the relation.

`GET /entities/{id}/relations` accepts `direction` (`out` | `in` | `both`,
default `out`) and returns `{ items }` with the entity at the other end of
each edge resolved — the caller asking for an entity's edges always needs to
know what is on the other side, and making them fetch each one is an N+1 built
into the contract.

`GET /entities/{id}/chains` accepts `depth` (1–5, default 3) and returns
`{ root, maxDepth, truncated, chains }`. Each chain is a maximal path out of
the root with its steps, its `strength`, and `stoppedBy`.

## Traversal: what the database does and what the engine does

The database answers *reachability*: a recursive CTE collects the distinct
edges reachable from the root within `depth`, in one round trip. The pure
engine in `shared/graph/chains.ts` answers *composition*: it turns that edge
set into paths, multiplies the weights, detects cycles and ranks the result.

The split is not decoration. Reachability in the application would be N+1
queries per level; path composition in SQL would be untestable without Docker,
and the cycle rule is precisely the part that must be provable. The engine has
no database, so its tests run in `pnpm test`.

```sql
with recursive reachable as (
  select r.id, r.source_id, r.target_id, r.kind, r.weight, 1 as depth
    from relations r
   where r.user_id = $1 and r.source_id = $2
  union all
  select r.id, r.source_id, r.target_id, r.kind, r.weight, c.depth + 1
    from relations r
    join reachable c on r.source_id = c.target_id
   where r.user_id = $1 and c.depth < $3
)
select distinct id, source_id, target_id, kind, weight from reachable;
```

`c.depth < $3` is not optional. Without it a cycle — and there will be
cycles — never terminates. The bound is on the recursion, so the query
terminates even when the graph is a loop; the engine then reports which chains
closed on themselves.

### Chain rules

| Rule | Behaviour |
| --- | --- |
| A chain is emitted only when it is maximal | no prefixes: a path is reported when the walk cannot continue |
| `stoppedBy: "end"` | the last entity has no outgoing edges |
| `stoppedBy: "depth"` | the walk reached `maxDepth` and more edges existed |
| `stoppedBy: "cycle"` | the next step would revisit an entity already on this path |
| The closing edge of a cycle is not in the path | `loopsTo` names the entity it would have returned to |
| `strength` | the product of the path's weights |
| Root with no outgoing edges | zero chains, not one empty chain |
| Order | by `strength` descending, then fewer steps first, then relation ids lexicographically |
| Cap | at most 200 chains; beyond that `truncated` is true |

The cap exists because fan-out is multiplicative: a graph with 10 outgoing
edges per node produces 100 000 chains at depth 5. A cap that is reported is a
bounded answer; no cap is a request that stops responding.

## Failure guarantees

| Condition | Status | Code |
| --- | --- | --- |
| No session, or malformed Bearer header | 401 | `UNAUTHORIZED` |
| Body or query fails Zod | 400 | `VALIDATION_ERROR` |
| `id` is not a uuid | 400 | `VALIDATION_ERROR` |
| Entity absent, or owned by someone else | 404 | `NOT_FOUND` |
| Relation endpoint absent or owned by someone else | 404 | `NOT_FOUND` |
| `sourceId == targetId` | 400 | `VALIDATION_ERROR` |
| `weight` outside `[0, 1]` | 400 | `VALIDATION_ERROR` |
| The same `(source, target, kind)` twice | 409 | `CONFLICT` |
| Anything else | 500 | `INTERNAL_ERROR` |

Session before body: a request with no session and an invalid body is 401, not
400. A 400 would tell an unauthenticated caller that the route exists and what
shape it expects.

## Scenarios

### Entities

| # | Given | When | Then |
| --- | --- | --- | --- |
| EN-01 | a session | `POST /entities` with `{ kind: "book", title: "Dune" }` | 201, the entity has an id, `createdAt` equals `updatedAt`, `userId` is not in the response |
| EN-02 | a session | `POST` with `kind: "Book"` or `"my book"` or `""` | 400, nothing is written |
| EN-03 | a session | `POST` with a 201-character title | 400 |
| EN-04 | a session | `POST` with `{ title: "  Dune  " }` | 201 and the stored title is `Dune` |
| EN-05 | three entities of two kinds | `GET /entities?kind=book` | only the books, newest first |
| EN-06 | 5 entities | `GET /entities?limit=2`, then the same with `nextCursor` | 2 + 2 + 1, no repeats, no gaps |
| EN-07 | a full page that is also the last | `GET` with the returned cursor | an empty page and `nextCursor: null` |
| EN-08 | a session | `GET /entities?cursor=not-base64` | 400 |
| EN-09 | an entity of another owner | `GET /entities/{id}` | 404 |
| EN-10 | an own entity | `PATCH` with a new title | 200, the title changed, `updatedAt` moved, `createdAt` did not |
| EN-11 | an own entity | `PATCH` with `{ kind: "note" }` | 400 — unknown field |
| EN-12 | an entity with edges in and out | `DELETE /entities/{id}` | 204, the entity and every edge touching it are gone |
| EN-13 | an entity of another owner | `DELETE` | 404 and the row survives |
| EN-14 | a session | `GET /entities/nao-e-uuid` | 400 |

### Relations

| # | Given | When | Then |
| --- | --- | --- | --- |
| RL-01 | two own entities | `POST /relations` with `kind: "inspired"` | 201, `weight` defaults to 1 |
| RL-02 | the same pair and kind already linked | `POST /relations` again | 409, and still one edge |
| RL-03 | the same pair, a different kind | `POST /relations` | 201 — the triple is the identity |
| RL-04 | one own entity | `POST` with `sourceId == targetId` | 400 |
| RL-05 | an own entity and one of another owner | `POST /relations` | 404, nothing is written |
| RL-06 | a session | `POST` with `weight: 1.5` or `-0.1` | 400 |
| RL-07 | a session | `POST` with `weight: 0` | 201 — a recorded edge that carries nothing |
| RL-08 | `a → b` and `c → a` | `GET /entities/a/relations?direction=both` | both edges, each with the far entity resolved |
| RL-09 | `a → b` | `GET /entities/a/relations?direction=in` | empty |
| RL-10 | a relation of another owner | `DELETE /relations/{id}` | 404 and the row survives |

### Chains

| # | Given | When | Then |
| --- | --- | --- | --- |
| CH-01 | `a →(1) b →(0.5) c` | `GET /entities/a/chains` | one chain, two steps, `strength` 0.5, `stoppedBy: "end"` |
| CH-02 | `a → b`, `a → c` | chains from `a` | two chains of one step |
| CH-03 | `a → b → a` | chains from `a` | terminates; one chain `a → b`, `stoppedBy: "cycle"`, `loopsTo: a` |
| CH-04 | a path of 6 edges | `GET ...?depth=3` | one chain of 3 steps, `stoppedBy: "depth"` |
| CH-05 | a session | `?depth=0`, `?depth=6`, `?depth=abc` | 400 |
| CH-06 | an isolated entity | chains | `chains: []` |
| CH-07 | `a →(0.9) b` and `a →(0.4) c →(1) d` | chains | the 0.9 chain first — strength ranks, length does not |
| CH-08 | an entity of another owner | chains | 404 |
| CH-09 | edges that belong to another owner between own entities | chains | not traversed |

### Engine (`shared/graph/chains.ts`, no database)

| # | Given | Then |
| --- | --- | --- |
| GR-01 | no edges | `[]`, not one empty chain |
| GR-02 | a two-edge path with weights 0.5 and 0.5 | one chain, `strength` 0.25 |
| GR-03 | `a → b → a` | terminates, `stoppedBy: "cycle"`, `loopsTo: "a"`, the closing edge absent from the path |
| GR-04 | `a → b → c → b` | the cycle is detected on the second visit to `b`, not on the first |
| GR-05 | a diamond `a → b → d`, `a → c → d` | two chains, `d` reached twice — a repeated *node* across chains is not a cycle |
| GR-06 | `maxDepth` 2 over a 4-edge path | `stoppedBy: "depth"` at 2 steps |
| GR-07 | `maxDepth` of 0, 6, 2.5, or NaN | throws — the limit is not negotiable |
| GR-08 | edges given in two different orders | identical output |
| GR-09 | a fan-out that exceeds the cap | 200 chains and `truncated: true` |
| GR-10 | a chain through a 0-weight edge | `strength` 0, and it ranks last |

## What this slice does not promise

The traversal is outward only. "What led to this investment?" is the inward
walk, and it is the same query with `target_id` and `source_id` swapped — but
it is not written here, because an unused direction is an untested direction.

There is no shortest-path, no centrality, no "related to" scoring. Those belong
with the vector memory, where similarity gives them something to rank against.
