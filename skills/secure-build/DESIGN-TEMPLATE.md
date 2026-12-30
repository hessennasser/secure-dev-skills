# System design template

Copy from the line below into `docs/system-design.md`. Delete a section that does not apply and say so in one line. Prefer tables to prose; for a small product it stays around 200 lines.

---

# <Project>: system design

<Date>. <Two sentences: what it does, and for whom.>

## 1. Goals and limits
What must work on day one. What is out of scope. Expected size: customers, requests, storage, and the growth that would change this design.

## 2. Glossary
One word per concept, used everywhere.

## 3. Actors and assets

| Actor | Signs in with | May do | Must never |
|---|---|---|---|

Include the visitor, each customer role, team members, API keys, staff, background jobs, outside services, and a customer whose access has ended.

| Asset | Owner | Harm if read, changed or lost |
|---|---|---|

## 4. System map
A mermaid diagram: clients, proxy, api, worker, database, cache, storage, outside services. Mark what faces the internet.

## 5. Trust boundaries

| Boundary | What crosses | Enforced by (one component) | When the check cannot run | Rules |
|---|---|---|---|---|

## 6. Modules

| Module | Owns (tables) | Offers | May use |
|---|---|---|---|

## 7. Data model
Main tables, the owner column of each, unique constraints that protect money and limits, and what is encrypted, hashed or deleted, and when.

## 8. Critical flows
For login, payment, and each flow that moves an asset: the steps, then

| Case | What happens |
|---|---|
| Runs twice | |
| Runs in parallel | |
| Stops halfway | |
| An answer arrives late or out of order | |
| Abandoned: what is given back, exactly once | |
| The outside service is down | |
| The user is suspended or refunded afterwards | |

## 9. Abuse cases
How someone would steal, cheat or break this, the most profitable first, and the rule or test that stops each. Include the honest customer who becomes dishonest, and an insider.

## 10. Patterns
Only those in use: pattern, the problem here, where.

## 11. Running it
Environments, deployment and rollback, backups and restore, alerts, who is told.

## 12. Decisions

| Decision | Why | Turned down | Look again when |
|---|---|---|---|
