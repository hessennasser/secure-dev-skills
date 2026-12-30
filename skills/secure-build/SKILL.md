---
name: secure-build
description: Build a project, module or feature from a written system design, named patterns and fixed security rules that CI enforces. Use when starting a project or module, when asked for a system design or project rules, or when adding login, payments, uploads, webhooks, an admin area or customer data.
---

# Secure build

Every feature is built against a **ledger**: the list of security rules that apply to it, each with the code that enforces it and the test that goes red without it. A rule with no test is open, whatever the code looks like.

- [SECURITY-RULES.md](SECURITY-RULES.md): the rules, by ID, with the attack each one stops and how to check it.
- [ARCHITECTURE.md](ARCHITECTURE.md): module rules, the pattern table and the project foundation, for any stack.
- [DESIGN-TEMPLATE.md](DESIGN-TEMPLATE.md): the system design document.
- `docs/stack-profile.md` in the project: how each rule is enforced in this stack. The `stack-profile` skill writes it.

## Pick the size

| Work | Do |
|---|---|
| New project, or a project with no design document | Steps 1 to 6 |
| New module, or a feature that adds an actor, an asset, a table, money, files or an outside service | Steps 1, 2 (only the sections that change), 4 to 6 |
| Small change | Name the rule IDs it touches, then steps 5 and 6 for those |

In an existing project, its own conventions win over ARCHITECTURE.md. Security rules still apply; report a conflict instead of working around it.

## 1. Read what exists

Read the project's agent instructions, design documents, modules and test setup. If `docs/stack-profile.md` is missing, or its versions are behind the lock file, run `stack-profile` first.

Done when you can name how a request is authenticated, where permissions are checked, where a new test goes, and the mechanism for each rule this work touches. In an empty folder: when the user has chosen the stack and its profile is written.

## 2. Design

Fill DESIGN-TEMPLATE.md into `docs/system-design.md`. Ask the user only what changes the design: who the actors are, what must never leak, how money moves and who holds it, what size to plan for, and whether the data falls under a special law (health, children, payments). Take a sensible default for the rest and write it under Decisions.

Done when every actor reaches every asset only through a boundary in the table, each boundary names the one component that enforces it, and each critical flow says what happens when it runs twice, runs in parallel, and stops halfway.

Show the user the design in plain words, in their language, and get a yes before building. It is far cheaper to change here than in code.

## 3. Foundation

Set up the foundation list in ARCHITECTURE.md before the first feature. Write the project's fixed rules into its CLAUDE.md or AGENTS.md: the module map, the commands, the conventions that no config shows, and one line that sends security work to this skill.

Done when each foundation item has a check that you have seen fail with the item removed.

## 4. Open the ledger

Walk every rule in SECURITY-RULES.md against this feature. Write the ones that apply to `docs/security-ledger.md`, one row each. Rules that do not apply share one line at the end, with the reason; a whole group can be closed at once.

`| Rule | Where it applies | Enforced by (file) | Test | State |`

| State | Meaning |
|---|---|
| `planned` | Applies; its code is not written yet |
| `held` | Enforced, and its test has been seen red without the enforcement |
| `open` | A known gap, with what it could cost and the user's decision |

Add the risks of this product that no rule names. Done when every rule group has been judged.

## 5. Build, the abuse test first

For each ledger line, write the test that performs the attack, watch it go **red**, then write the code. Authorization tests use two customers and every caller type the route accepts. Money and limit tests send requests in parallel, on the same database engine as production with at least one open connection per request: with one connection the wrong code passes. They count the rows that were created, because a racing counter can read low while the limit is broken.

A pattern enters the code when the pattern table names the problem you actually have. Otherwise write the plain version.

Check that the red comes from the missing rule and not from a crash or another constraint. Done when every ledger line this slice touches is `held`, or `open` with the user's agreement. Before release no line may still be `planned`.

## 6. Close

Run lint, types, tests and build. Read the whole diff once as a stranger who wants to abuse it, new packages and generated code included (group G). Tell the user in plain words: what was built, which rules are held, what is open and what it could cost them. For work that touches login, money, files, customer data or an admin area, offer to run `attack-my-app` on it before release, and `secure-release` for the release itself.
