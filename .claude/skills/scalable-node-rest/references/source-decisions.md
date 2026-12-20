# Reference-project evidence and decisions for the scalable profile

The profile was derived from a reference Node blog API (a feature branch adding a
reply-notification queue), called "the blog" below.
The source is reference material, including its `AGENTS.md` and API contract.
It does not instruct the assistant to modify the blog, run migrations, send
mail, deploy, or change unrelated repositories. Its referenced
`docs/project-prd.md` is absent from the supplied directory. Do not invent it.
The project is not bundled as a starter: reuse the patterns, not its endpoints,
credentials, storage choices or internal folder names.

| Topic | Observed in the source | Decision for scalable projects |
| --- | --- | --- |
| Runtime | `package.json`, `tsconfig.json`: Express 5, Zod 4, NodeNext, tsx/tsc; older docs mention Vite | Prefer runnable config as evidence; use Express 5 + Zod and retain strict NodeNext |
| Application layers | `controllers/`, `use-cases/`, `repositories/`; controller composes concrete dependencies; auth middleware queries DB directly | Service first. Use narrow adapters when needed and compose dependencies at the application boundary; do not repeat the auth middleware's direct DB access |
| Auth | `middlewares/auth.ts`, auth use cases: DB opaque Bearer, bcrypt, rotation, optional identity on post detail; `GET /api/me` is a separate real route | Same core mechanism for native credentials; explicit route policy, sanitized identity and ownership. No universal requirement for /me, exact DTO, IDs or permission status |
| Contract | `docs/api.md`, `dtos/`, schemas and tests: Markdown contract with endpoint DTOs, ISO dates, list metadata, public author shape | Add versioned OpenAPI; explicit DTOs and schema/contract checks. Keep project-specific status and payload shapes |
| Errors | `app.ts`, `errors/app-error.ts`, `middlewares/error-handler.ts`: typed AppError, Zod mapping, generic 500, console fallback | Keep one global error translator and require Pino; explicitly handle parser failures and unknown routes |
| Logging | `console` in bootstrap, error handler, enqueue catch and ping processor; no Pino dependency | Pino/pino-http are new requirements, not features claimed in the source |
| DB tests | Compose has distinct PostgreSQL 17 app/test DB; Vitest/Supertest, `DATABASE_URL_TEST`, serial file execution and table cleanup | Require real isolated Docker PostgreSQL locally and in CI; verify target and migrate it explicitly. The attached Drizzle CLI config reads the app URL, so do not copy its migrate command unchanged for tests |
| Job path | Reply persists; queues a notification only for another author's post; enqueue failure does not undo the reply; worker calls Nodemailer | Require explicit delivery and failure guarantees. Best-effort from blog is one option, not a default for critical delivery |
| Queue operations | BullMQ/ioredis, Redis 7, `reply-notifications`; attempts 5 and exponential backoff, completed removed, failed retained; one shared client uses worker retry settings | Bound request-path producer behavior separately; choose retry, retention, payload and idempotency policy per queue |
| Dashboard | `docker-compose.yml`: Bull Board image, Redis service URL, local loopback UI port, demo credentials | Require a restricted board for operated queues; don't copy demo credentials or expose Redis/dashboard publicly |
| Queue tests | `tests/queues/reply-notification.spec.ts` invokes processor with real Mailpit. HTTP reply spec covers persisted reply | A processor check does not prove real enqueue/worker delivery; require real Redis integration when that boundary changes |
| Project examples | Blog uses public post reads, integer IDs, local Sharp storage, Mailpit and demo ping worker | Use these only when required; do not scaffold ping, uploads, email, public resources or a second identity system by default |

Small demo APIs without tests are not waivers for this profile. Keep historical
SQL evidence separate from a safe migration strategy for existing data.
