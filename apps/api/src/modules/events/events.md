# events

The immutable record of plan facts. Spec: `../../../docs/specs/events.md`.

- `events.routes.ts` — method, path, actor middleware.
- `events.controller.ts` — Zod validation of the consumed input, DTO, status.
- `events.service.ts` — policy. Append only: a correction is a new event.
- `events.repository.ts` — Drizzle. No query without `user_id` in the predicate.
- `event-response.dto.ts` — public projection. Never includes `userId`.

Entry points: `POST /api/v1/events`, `GET /api/v1/events`.

Allowed dependencies: `db/`, `errors/`, `middlewares/`, Zod, Drizzle. Nothing
from other modules.

Constraints worth knowing before changing this:

- `seq` is the ordering and the cursor, not `occurredAt`. Facts arrive late and
  back-dating must not reorder a fold.
- The payload schemas are `.strict()`. A new field is a contract change: update
  the spec, the schema, OpenAPI and a test in the same commit.
- `resolveActor` is a placeholder for the auth slice. It already produces an
  actor and every predicate consumes it, so replacing it changes no SQL.

Tests: `../../../tests/events/` (integration, real Docker PostgreSQL).
