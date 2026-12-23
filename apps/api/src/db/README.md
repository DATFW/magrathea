# db

Owns the PostgreSQL connection and the Drizzle schema. Nothing here knows about
HTTP: no Express types, no DTOs.

- `schema.ts` — table definitions. The persistence contract.
- `client.ts` — the lazily created pool. One per process.
- `../../drizzle/` — committed SQL migrations. Never edit an applied migration;
  add a new one.

Allowed dependencies: `drizzle-orm`, `pg`. Nothing from `modules/`.

Repositories in `modules/<domain>/<domain>.repository.ts` import the schema and
receive a `Database` — they never create their own pool, so a test can hand them
the isolated Docker instance.
