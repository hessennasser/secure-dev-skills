---
name: secure-release
description: Decide with evidence whether a version is safe to release, then deploy it, watch it and handle a security incident. Use before a release or first launch, when setting up CI, deployment, monitoring or backups, or when a secret leaked or someone may have broken in.
---

# Secure release

A release is a **gate**: each line below has evidence from today and from this exact version, or the user has accepted the gap. "It should be fine" is a gap.

If something is happening now (a leaked secret, strange activity, customer data outside), go to [INCIDENT.md](INCIDENT.md).

## 1. The gate

Name the commit. Then fill this table in the project's release notes for the owner:

| Check | Evidence | How |
|---|---|---|
| Tests, types, lint and build pass from a clean checkout with the lock file | Command and result | Commands in `docs/stack-profile.md` |
| No line in `docs/security-ledger.md` is `planned`; each `open` line has the owner's decision | The ledger | `secure-build` |
| Known vulnerabilities are closed or decided | Lookup of today | `known-vulns` |
| Doors that are new or changed since the last release were attacked | Report | `attack-my-app` |
| No secret in the code, the history, the image or the browser bundle | Scanner result | S1 |
| Production settings refuse to start when unsafe | Test | S2 |
| Database changes work on a copy with real size, and the old version still runs during the change | Timing and result | Expand, move, then contract |
| The way back works: the previous version starts on the new database | Tried once | |
| A backup from today exists, and a restore has been tried | Dates | P5 |
| Someone is told when it breaks or is attacked, and a test alert arrived | The alert | P6 |

For a first launch add: P1 to P3 on the real server, HTTPS and headers (B3), a `security.txt` or an address for reports, the privacy page, and who answers at night.

Give the owner one answer: **ready**, **ready with these accepted risks**, or **not ready because of these**. Done when every line has evidence or a decision.

## 2. Build once, deploy that

CI installs from the lock file, holds read-only permissions, pins outside actions to a full commit, and gives no secret to pull requests from outside. It builds one artifact, and the same artifact moves from staging to production. When a check cannot run, the pipeline fails.

Deploying and changing a live server need the user's yes to that version. Release to a small share first where the platform allows it.

## 3. Look after it

Within the first hour: errors, response time, failed logins, refused access and money totals against the hour before. Check from outside, logged out, that private routes refuse and that only the intended ports answer. State beforehand which number means going back, and go back when it is reached.

Done when the numbers are normal, or the previous version is running again.

## 4. Keep it safe

| When | What |
|---|---|
| Each week | `known-vulns`; look at refused access and alerts |
| Each month | Updates; accounts, keys and team members that should be gone |
| Each quarter | A restore from backup; `attack-my-app` on the areas with the oldest coverage; support dates of the runtime, framework and OS |
| Each incident | A new rule, test or alert |

Offer to schedule what the user wants. A schedule is theirs to turn on.
