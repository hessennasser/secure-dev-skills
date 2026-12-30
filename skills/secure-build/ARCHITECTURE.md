# Architecture

The rules are the same in every stack. Take the concrete class, setting or command from `docs/stack-profile.md`, and keep to the framework's own way of doing things.

Default: a **modular monolith**. One codebase and one image, run in roles (`api`, `worker`). Split a service out only after measuring a need: a part that must scale on other machines, a different runtime, or a security boundary that needs its own process.

## Module rules

1. Direction: HTTP edge → domain modules → platform (config, storage, cache, queue, logging). Platform holds no business rules.
2. A module owns its tables. Others call its service; repositories are not exported.
3. No cycles, and no framework trick that hides one. A backward need becomes an event, or the shared piece moves down.
4. Route handlers are thin: validate, call one service, return a typed result.
5. Business rules and permission checks live in the service, so every door meets them (rule A4).
6. One transaction belongs to one use case, opened in the service that leads it. It passes its transaction to the other services it calls, and rows are locked in one fixed order written in the design. Emails, webhooks and jobs go out after commit; when losing one matters, use an outbox.
7. One error shape: status, code, message and a reference id. Clients branch on the code.
8. The environment is read in the config module only.

## Patterns, by the problem you have

| Problem in front of you | Pattern | Skip it when |
|---|---|---|
| Two or more real variants of one behaviour (payment providers, storage) | Strategy behind an interface, chosen in one factory | There is one variant |
| An outside API's shapes leak into the code | Adapter in its own folder; the domain sees our types | — |
| A record moves through states (order, video, subscription) | State machine: one table of allowed moves, one method that performs them with a conditional update | Two states with one move |
| Who may do what depends on several facts, or a record has two owners (a patient and a clinic) | Policy: one function `(principal, action, resource) → allow or reason`, with a matching query filter for lists | A plain owner check |
| Work is slow, or may fail and retry | Queue + worker, idempotent job keyed by a business id | Fast and safe to repeat inline |
| Another module must react | Domain event | The caller needs the answer now |
| An event must not be lost after a commit | Transactional outbox | Loss is harmless |
| The same request may arrive twice (payments, mobile) | Idempotency key with a unique index | The action is naturally repeatable |
| Shared limited thing (stock, seats, balance, coupon) | Conditional update, or a row lock in a transaction | — |
| Two time ranges must not overlap (bookings, shifts) | An exclusion constraint where the database has one; otherwise a lock on the parent row and a check inside it | — |
| Queries repeated in several services | A query method on the owning service | Used once |
| An outside service is slow or down | Timeout, limited retries with jitter, circuit breaker | — |

Repository wrappers over the ORM, CQRS, event sourcing, generic base services and microservices need a written reason under Decisions.

## Foundation of a new project

Each item has a check that fails without it.

| Item | What it does | Rules |
|---|---|---|
| Closed by default | One global check refuses, and a route is opened by name; a test compares the framework's own route list with a written list of public ones | A1 |
| Typed principal | One place verifies the caller and sets who they are, with a type for each kind of caller | A4 |
| Input | Every request passes a schema that refuses unknown fields; body size limits | A6, N1 |
| Config | A schema validated at startup, with production-only refusals | S2, S3 |
| Database | Schema changes through migrations only, ids that cannot be guessed, foreign keys and unique constraints, a missing owner throws | A3, M2 |
| Errors | One error handler, with a reference id | D3 |
| Limits | Rate limit store shared by all instances (the database is enough for a small app), the exact proxy trusted for the client address; one shared set of upload limits | R1, R3 |
| Headers | Security headers, CORS list | B3 |
| Logs | Structured, with secret fields redacted; audit log for staff and money | P6 |
| Boundaries | An import checker for the language, or a test over the import graph, that fails on a cycle or a forbidden import | module rules |
| Test stack | The same database engine as production, in a container or embedded; helpers for two customers and for parallel requests | A2, M2 |
| CI | Lock-file install, lint, types, tests, build, secret scan, `known-vulns` lookup, read-only permissions | S1, P4, G1 |
| Images | Multi-stage, non-root, healthcheck; database and cache not published | P1, P3 |

Web front ends: sessions in `HttpOnly` cookies, a server-only data layer that checks session and owner and returns named fields (B4, D1), and server addresses and keys kept out of the variables that the build copies into the browser bundle.

Backends as a service (Supabase, Firebase and the like): the browser talks to the database, so the access rules in the database are the global check. They start closed, live in the repository, and have the same two-customer tests.

## Names

Folders by feature (`orders/`), files and tables by the framework's convention, booleans that read as questions. One word per concept across database, code, API and screens; write the words in the design's glossary.
