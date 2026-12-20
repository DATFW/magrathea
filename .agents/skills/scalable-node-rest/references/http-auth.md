# HTTP, global errors, DTOs and authentication

## Define the contract before coding

Keep `docs/openapi.yaml` in OpenAPI 3.1, with stable operation IDs and reusable
components for success DTOs, errors and auth. Each operation specifies
method/path, body/params/query, media types, auth classification, pagination,
response/status/error codes, and examples using fake data. Omit response
content for a 204. Specify nullable/optional fields and date/ID types.
Document and test the same status/body that the app actually returns. Validate
the spec in CI and compare critical responses with the published schema;
a Swagger UI page alone does not verify runtime behavior.

Use an `http` security scheme with `scheme: bearer`; do not label an opaque
token JWT. Under global auth, explicitly set `security: []` for public
operations; use `security: [{}, { bearerAuth: [] }]` for optional auth, with
the matching component name. Describe that supplied invalid credentials
are rejected, even on an optional route. Source:
[OpenAPI 3.1](https://spec.openapis.org/oas/v3.1).

## Parse input and map output

Zod parses all consumed body, params and query values; choose whether unknown
keys are rejected or stripped in the contract. Pass only parsed values into
services. Always derive identity and ownership from trusted actor context.
Controllers map results using named response DTOs that select an explicit
allowlist. Never return raw database rows, sensitive internal attributes,
passwords/hashes, storage paths or arbitrary relation graphs. A token appears
only in the documented issuance response. Translate internal paths to public
URLs when in scope; serialize timestamps to ISO 8601 and document time zone.
Keep success shapes per operation; `{ data, meta }` suits a paginated result
when defined, and is not an automatic wrapper for all endpoints.

## One global error handler

Mount Pino request context first, then request parsers and routes, then an
unmatched-route 404 adapter, then the four-argument error middleware. If
`res.headersSent`, delegate with `next(error)`. Await/return async work.
Express 5 forwards thrown errors and rejected promises from returned handlers;
callbacks still need explicit error forwarding. Do not wrap every controller
in a duplicate `try/catch`. Catch in a service only to translate a known
failure, run compensation/cleanup, or implement a documented best-effort path.
See [Express error handling](https://expressjs.com/en/5x/guide/error-handling/).

Trace a failure end to end. For example, a repository may recognize a
specific unique constraint. Translate that known conflict to the documented
domain error and map it once at the HTTP edge. An unrelated database outage
must remain an unexpected error. Preserve the internal cause and log once
with correlation and redaction. Test both outcomes and verify that neither
returns a raw driver message or sends a second response.

Use stable application codes and safe messages. An `AppError` with a known
code/status, or a domain error translated at the edge, can represent expected
failures. Never trust arbitrary error object's status, message or details.
Default error shape for new projects:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid request data", "details": [{ "path": "title", "message": "Required" }] } }
```

| Condition | Default HTTP / machine code |
| --- | --- |
| Invalid input, malformed JSON | 400 / VALIDATION_ERROR; sanitized field details for Zod |
| Missing, invalid, expired or revoked auth (if applicable); bad login | 401 / UNAUTHORIZED; generic login message |
| Valid actor lacks permission on an existence-disclosed resource | 403 / FORBIDDEN |
| Unknown route, missing resource, or concealed private resource | 404 / NOT_FOUND |
| Known uniqueness or state conflict | 409 / CONFLICT |
| Unexpected failure | 500 / INTERNAL_ERROR; generic body and correlated Pino error |

Map parser/upload failures explicitly when the contract defines 413/415 or
other statuses. Match parser error types instead of leaking raw body input.
Use an appropriate Bearer challenge on protected-resource 401 responses.
On 500, retain sanitized diagnostics internally; no stack, SQL, driver
parameters, credentials or internal exception messages in the client body.
Document `details` as optional; validation details have stable path/message
fields. Avoid double logging and double sending; test both known and unknown
failures and error middleware order.

## Auth policy

Classify every operation:

- **Public:** no identity required; never leak private fields via a public DTO.
- **Protected:** missing, malformed, invalid or no longer valid Bearer is 401.
- **Optional:** absent header is anonymous; a supplied invalid header is 401.
  Set a typed actor only after authentication. Restrict identity to required
  fields, e.g. an ID, never the stored token/hash. Obtain actor from validated
  server context, never body/query/caller-supplied owner ID.

For new native credentials use the team's opaque Bearer pattern: generate a
cryptographically random token (32 bytes as hex is the reference pattern),
check it server-side by the approved session lookup, and rotate on successful
login. Failed login does not change session state. Use bcrypt for password
hash/compare, never for plaintext storage. Pick and document the bcrypt cost
(the blog uses 10) and policy, and keep login failure generic. Avoid unbounded
password input and silent bcrypt input truncation. Enforce uniqueness at DB
level and handle duplicate-registration races with the documented conflict
code. Send credentials only over HTTPS outside local testing; accept Bearer
only in the Authorization header, with one nonempty token and no extra
segments. Never log it or put it in a URL.

For a greenfield production API document session storage and lookup, storage
protection, lifetime, rotation and revocation decisions before implementation.
Prefer a digest at rest for newly designed opaque sessions; the blog stores
the token itself, which is a compatibility fact, not a migration
instruction. Do not assume multi-device sessions, refresh, JWT, RBAC or a
logout route. If the reference model lacks expiry/revocation, record the
limitation and resolve the production policy before readiness. Preserve
existing approved identity providers and contracts; record migration decisions
with tests rather than introducing a parallel login flow.

Authorization is a service/persistence policy. For private/tenant-scoped
data, default to an owner/tenant-scoped lookup and 404 for absent or
inaccessible data, including read/update/delete. For a resource whose
existence is intentionally disclosed (such as a public blog post), return
403 for authenticated unauthorized mutations and 404 for missing resources
when the contract says so. Constrain the actual write by authorized
owner/tenant, not only a prior read. Test at least two identities and
validate nested resource membership (e.g. reply belongs to the requested
post). Do not infer an administrator or post-author override.
