# Stack

Pinned versions. The Protel standard requires the project's versions and the
supported Node and PostgreSQL versions to be documented — this is that document.

## Core

| Layer | Choice | Version | Note |
| --- | --- | --- | --- |
| Runtime | Node.js | 20.11+ | what the machine has today |
| Language | TypeScript | 5.6.3 | `strict`, ESM/NodeNext, explicit `.js` imports |
| Server | Express | 5.x | 4 reached end of life; the route syntax changed |
| Validation | Zod | 4.x | all consumed input, no exceptions |
| Database | PostgreSQL | 16.4 | the same major in dev, test and production |
| Extension | pgvector | 0.7+ | embeddings in the same database |
| ORM | Drizzle | 0.44.x | with the `pg` driver |
| Logs | Pino + pino-http | 9.x / 10.x | structured JSON, credentials redacted |
| Contract | OpenAPI | 3.1 | validated in CI |
| Tests | Vitest + Supertest | 2.x / 7.x | `createApp()`, no ports opened |
| Client | React + Vite | 19.2 / 6.x | Vite 6, not 7 — see below |
| Styles | Tailwind | 4.x | |
| 3D | three + @react-three/fiber | 0.187 / 9.x | only where there are two inputs and one output |
| Local LLM | Ollama | — | behind the `LanguageModel` interface |
| Infra | Docker + Nginx | — | Postgres always in a container |

### Why Vite 6 and not 7

Vite 7 calls `crypto.hash`, which only exists from Node 20.19. On this machine
(20.11) the build breaks. When Node goes up, Vite can go up.

### Why exactly PostgreSQL 16.4

The standard requires *"the project's supported PostgreSQL major with a dedicated
test instance"*. The same major everywhere, pinned in `compose.test.yaml`. A
major-version difference between test and production turns the integration gate
into a ceremony: it passes in the place where nobody will run the code.

## What was left out, and why

| Rejected | Came from | Reason | Decision |
| --- | --- | --- | --- |
| Kubernetes, serverless | PRD | one user, one process | [ADR-001](decisions.md) |
| Neo4j | PRD | `WITH RECURSIVE` is enough and allows `JOIN` with the rest | [ADR-002](decisions.md) |
| MongoDB | PRD | `jsonb` does the same in the same database | [ADR-002](decisions.md) |
| Pinecone, Weaviate | PRD | `pgvector` is enough up to ~1M chunks | [ADR-002](decisions.md) |
| Kafka, RabbitMQ | PRD | there are no independent producers or consumers | [ADR-001](decisions.md) |
| Redis | PRD | no measured cache problem | [ADR-002](decisions.md) |
| tRPC | prototype | the contract has to be readable by Python and MCP | [ADR-003](decisions.md) |
| JWT | prototype | cannot be revoked; a seven-day window | [ADR-004](decisions.md) |
| Nx, Turborepo | PRD | one repository, one build | [ADR-001](decisions.md) |
| Git Flow | PRD | five branch types for one developer | [ADR-008](decisions.md) |
| LangChain | brain dump | see below | — |

### About LangChain

The brain dump plans "Python + LangChain, when needed". It is left out **for
now**, not on principle.

The reason is concrete: what LangChain brings — chaining calls, splitting text,
managing prompts — is a few dozen lines of TypeScript that are already written in
this repository. What it brings in exchange is a large dependency, with an
unstable API, and a second runtime. The prototype already had it in
`package.json` with five `@langchain/*` packages, and none of them was used in
any file.

It comes in when there is a need with a name: a real multi-agent orchestrator, or
a set of tools not worth reimplementing. At that point, behind the
`LanguageModel` interface, like everything else.

## Development tools

| Command | What it does |
| --- | --- |
| `pnpm dev` | Vite client |
| `pnpm api:dev` | API with reload |
| `pnpm check` | typecheck of the client and the API |
| `pnpm test` | engines and HTTP contract, no external dependencies |
| `pnpm test:db:up` | disposable PostgreSQL in Docker |
| `pnpm db:test:migrate` | migrations against the test instance |
| `pnpm test:integration` | tests against real PostgreSQL |
| `pnpm test:db:down` | removes the container and the volume |
| `pnpm build` | client + server bundle |

## Environment variables

| Variable | Required | Note |
| --- | --- | --- |
| `DATABASE_URL` | yes, in production | no default value, on purpose |
| `DATABASE_URL_TEST` | only in tests | never falls back to `DATABASE_URL` |
| `PORT` | no | 3001 |
| `NODE_ENV` | yes in tests | the gate requires `test` |
| `LOG_LEVEL` | no | `silent` in test |
| `OLLAMA_URL` | when there is a local LLM | |
| `EMBEDDING_MODEL` | when there is memory | recorded on every vector |

No default values for database connections. A `DATABASE_URL` with a default
value is how a test run ends up writing to the wrong database.
