# Pino, Redis, BullMQ and Bull Board

For active degradation start with dev-incident. For capacity and rollout
changes use dev-infrastructure, adding dev-aws-review only on AWS. Use
dev-observability for the API, worker and downstream boundary. Keep
the profile-specific delivery and redaction rules below.

For a queued operation, compare ingress, oldest pending age, completion,
terminal failure and external acceptance over the same window. Document
what counts as delivered. A successful enqueue cannot prove that a worker
completed the effect. During an incident capture the deployed API and
worker revisions separately before attributing the change to a rollout.

## Logging requirements

Create one configured Pino root logger and add pino-http before request parsing
so validation and auth failures have request context. Generate a request ID
or accept one only from a trusted proxy with a bounded validated format;
return the documented correlation header. Use child loggers to bind
`service`, `environment`, `requestId`, `jobId` or `queue` as appropriate.
Use JSON to stdout in deployed environments; local pretty printing is
optional. Validate log level configuration and keep test output quiet except
when asserting logs or diagnosing failures.

Log events with stable names and minimal structured fields, e.g.
`requestId`, route template, method, status, duration, failure code and
safe resource ID. Use one request completion log, concise lifecycle and
job events, and one authoritative unexpected error log. Normal 4xx traffic
does not need stack dumps; warn on actionable expected operational failures.
Configure serializers/allowlists, then add Pino redaction for fields your
serializer actually emits: authorization, cookies, set-cookie, passwords,
tokens, session data, secrets and connection strings. Do not record raw
query strings, request/response bodies, job payloads, email contents or SQL
parameters by default. Redaction of structured paths cannot clean secrets
embedded in arbitrary messages, URL strings or error stacks: sanitize those
at the source. Add a test that captures output and verifies required context
and omission of sentinel secrets, including error cases.

For unexpected HTTP exceptions log sanitized cause/class and an internal
stack only if safe. Ensure pino-http completion and the global handler do
not both dump the same error. For jobs log outcome, duration, retry count
and safe identifiers, not recipient or content. Set an explicit retention
and access policy. See [pino-http configuration](https://github.com/pinojs/pino-http).

## When to use Redis and BullMQ

Use Redis + BullMQ for an approved asynchronous operation that can run after
the HTTP request, such as notifications, exports or external sync. Redis
caching is a separate opt-in decision with namespace, TTL, invalidation,
bounded failure and consistency policy. Keep source-of-truth state in
PostgreSQL. Do not enable caching, Redis or a background process solely
because the project uses this profile. If caching and queues coexist, protect
the queue from cache eviction and resource contention.

Use validated Redis configuration from environment, a private Redis service,
and auth/TLS where required. Separate app, test and production keys and
credentials. Scope queue names and BullMQ `prefix` per environment, do not
use ioredis `keyPrefix` with BullMQ. Use dedicated or suitable Redis with
`noeviction` for queue data and document durability/backup requirements.
Do not copy demo image tags, credentials or ports into production.

## Producer, processor and lifecycle

- Services declare when an event is eligible, using typed input. A queue
  adapter enqueues a named, validated and versioned payload when compatibility
  across deploys matters. Use minimum necessary fields or identifiers;
  never include credentials, private document bodies or unnecessary PII.
- A worker starts explicitly in bootstrap, never as an import side effect of
  `createApp()`. Processor validates consumed data and calls a narrow
  service/adapter, without HTTP. Instrument worker failure and connection
  errors; close listeners, workers, queues and owned Redis clients during
  bounded graceful shutdown. Choose concurrency based on dependency capacity.
- HTTP producers need bounded retries and a documented deadline so a Redis
  outage cannot hold the request indefinitely. Configure the producer and
  worker separately: when manually creating an ioredis worker connection,
  BullMQ expects `maxRetriesPerRequest: null`; do not blindly share that
  behavior with a request-path producer.
  See [BullMQ connections](https://docs.bullmq.io/guide/connections).
- Define attempts, bounded exponential backoff, time limits where applicable,
  retention of completed/failed jobs, and an operational replay policy.
  Handle permanent failures without endless retry. Assume retries and
  duplicate execution; design idempotent effects using a durable business
  identity or provider-supported idempotency. A BullMQ job ID alone is not
  proof of exactly-once delivery, especially after removal or replay.
- Define what success means. For best-effort effects, commit DB first,
  attempt bounded enqueue, and record a sanitized warning/metric when it
  fails; return the documented success only if the effect is explicitly
  best-effort. For required delivery, use a transactional outbox or another
  approved durable handoff and a re-drive process. Never promise atomicity
  between a PostgreSQL transaction and a Redis enqueue. Avoid an outbox when
  the effect really is disposable and the spec explicitly accepts loss.
- The blog's reply policy is a reference, not a universal feature: persist
  the reply, enqueue a notification only for another author's post, and
  keep the reply if best-effort enqueue fails. Distinguish persisted reply,
  queued job, processed job and accepted SMTP message in tests and logs.

## Bull Board and operations

Provide Bull Board for operated BullMQ queues. Use a separate internal admin
surface or explicitly protected admin mount with correct base path and queue
adapters. Register the exact environment's queues and prefix. For local
Docker bind the board to loopback; stage/prod keep it private behind approved
operator authentication/authorization and TLS. Prefer a read-only view
where supported and restrict destructive controls and retries to named
operators. Do not expose queue payloads, test credentials, or cross-environment
queue access. Document configuration, supported actions, and what to do with
a stuck/failed job. See [Bull Board](https://github.com/felixmosh/bull-board).

Document queue name, job names, payload/version, producer/consumer, delivery
guarantee, idempotency, retry/backoff/retention, shutdown, health/readiness,
and replay/triage owner. Verify access is denied without operator credentials
and job counts/labels refer to the right environment. Track backlog age,
failure rate and retry exhaustion; Bull Board is an inspection UI, not
alerting or a substitute for logs. Never drain, clean or replay a live queue
without the authorized operational scope and documented impact.
