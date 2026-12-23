# Spec — authentication

## Purpose

Every row in Magrathea belongs to someone. Today the owner is resolved from
`PLAN_OWNER_ID` by a placeholder middleware; this slice replaces it with a real
session, so that the ownership predicates already in every repository start
being enforced against a verified identity instead of a configuration value.

The project has one user today and may become public. The design assumes
several users from the first migration, because retrofitting ownership is the
expensive kind of change.

## Actors and permissions

| Operation | Classification |
| --- | --- |
| `POST /api/v1/auth/register` | public |
| `POST /api/v1/auth/login` | public |
| `GET /api/v1/auth/me` | protected |
| `DELETE /api/v1/auth/session` | protected |
| everything under `/api/v1/events` | protected (was: placeholder actor) |

## Session design

Decisions the standard requires to be recorded before implementation.

| Question | Decision |
| --- | --- |
| Token shape | 32 random bytes, hex — 64 characters. Opaque. Never a JWT. |
| Storage at rest | **SHA-256 digest**, never the token. A database dump does not yield usable sessions. |
| Lookup | by digest, unique index |
| Lifetime | 30 days from issue; `expires_at` checked on every request |
| Rotation | a successful login issues a **new** session; existing ones stay valid |
| Revocation | `DELETE /auth/session` deletes the current session row |
| Password hash | bcrypt, cost 10 |
| Password length | 8 to 72 bytes; longer is **rejected**, never truncated |
| Failed login | generic message; no session state changes |

Why a digest and not the token: the token is a bearer credential, so storing it
is storing a password. Hashing it costs one SHA-256 per request and removes a
whole class of consequence from a leaked backup. SHA-256 and not bcrypt here
because the token already has 256 bits of entropy — there is nothing to brute
force, and a slow hash on every request would be a self-inflicted bottleneck.

Why multiple sessions stay valid: the same person uses a phone and a laptop.
Killing the old session on each login would log out the other device, which
reads as a bug. Revocation is explicit.

## Data

```sql
create table users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  password_hash text not null,
  name          text,
  created_at    timestamptz not null default now()
);

create table sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now(),
  last_used_at timestamptz not null default now()
);
create index sessions_user_idx on sessions (user_id);
```

`email` is unique at database level, not by a prior `SELECT`: two simultaneous
registrations would both pass an application check and one would still fail at
insert. The constraint violation is mapped to 409 by name.

`on delete cascade` from `users`: deleting an account takes its sessions.

## Request and response

`POST /auth/register` consumes `{ email, password, name? }` and returns 201
with `{ token, expiresAt, user }`. Registering also signs in — a separate login
round trip right after registration serves nobody.

`POST /auth/login` consumes `{ email, password }` and returns 200 with the same
shape.

`GET /auth/me` returns 200 with `{ user }`.

`DELETE /auth/session` returns 204.

User DTO: `{ id, email, name, createdAt }`. Never `passwordHash`, never a token
outside the two issuance responses.

## Failure guarantees

| Scenario | Result |
| --- | --- |
| email already registered | 409 `CONFLICT`, no second row |
| malformed email | 400 `VALIDATION_ERROR` |
| password under 8 bytes | 400 `VALIDATION_ERROR` |
| password over 72 bytes | 400 `VALIDATION_ERROR` — never silently truncated |
| wrong password | 401 `UNAUTHORIZED`, generic message, no session created |
| unknown email | 401 `UNAUTHORIZED`, **same** message and timing shape as wrong password |
| no `Authorization` on a protected route | 401 `UNAUTHORIZED` |
| malformed header (`Basic x`, `Bearer`, `Bearer a b`) | 401 `UNAUTHORIZED` |
| unknown token | 401 `UNAUTHORIZED` |
| expired token | 401 `UNAUTHORIZED`, row left for the cleanup job |
| revoked token reused | 401 `UNAUTHORIZED` |
| another user's events | not visible; list returns only the actor's |

## Scenarios

| ID | Scenario |
| --- | --- |
| AU-01 | register returns 201 with a token and the user, never the hash |
| AU-02 | registering the same email twice is 409 and writes no second row |
| AU-03 | login with the right password returns a **different** token than register |
| AU-04 | login with a wrong password is 401 and creates no session |
| AU-05 | login with an unknown email gives the same body as a wrong password |
| AU-06 | a password over 72 bytes is rejected, not truncated |
| AU-07 | `GET /auth/me` with a valid token returns the user |
| AU-08 | `GET /auth/me` without a token, with a malformed header, or with an unknown token is 401 |
| AU-09 | an expired session is 401 |
| AU-10 | `DELETE /auth/session` revokes; the same token then gives 401 |
| AU-11 | the token is stored only as a digest — the raw token is absent from the table |
| AU-12 | `POST /events` requires a session; without one it is 401 and writes no row |
| AU-13 | two users do not see each other's events |
