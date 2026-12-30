---
name: known-vulns
description: Find published vulnerabilities (CVE, GHSA, CISA KEV) in a project's exact versions, decide which ones reach it, and close them. Use to audit or update dependencies, before a release, when a new CVE is in the news, or on a schedule.
---

# Known vulnerabilities

Most attackers try what is already published. This skill checks the exact versions in use against the public records, then works until each result is **fixed**, **not reachable** with the evidence, or **accepted** by the user with a date to look again.

It reads advisories to learn which versions are affected, what the attacker needs and where the fix is. That is enough to close a hole, so the work stays with advisories, patches and the project's own tests, and leaves exploit code alone.

## 1. Look it up

Print the names first. This sends nothing:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/known-vulns.mjs" <project folder> --list
```

Packages from a private registry are left out when the files show it. Look for names of the user's own packages that remain, and leave them out with `--skip <prefix>`. Then run without `--list`.

It asks [OSV](https://osv.dev), which gathers the GitHub Advisory Database and the language databases; the [CISA list](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) of vulnerabilities under attack; and [EPSS](https://www.first.org/epss/), the chance of an attack in the next 30 days. Lock files read: npm, Yarn, pnpm, Composer, Pipenv, Poetry, uv, PDM, pinned `requirements.txt`, Go, Cargo, Bundler, NuGet, Pub, Gradle and Mix.

Every lock file under the folder is read, so keep old copies outside it. Exit code 2 means **incomplete**: finish each line under INCOMPLETE with the tool it names before saying anything is clean.

## 2. Check what a lock file does not show

| Where | How |
|---|---|
| Runtime, framework, database, web server, base image, OS | The vendor's security page for the version in the stack profile, and whether that version is still supported |
| Container images | An image scanner the user has, such as Trivy, Grype or Docker Scout |
| Plugins, themes, scripts loaded from a CDN, copied code | The vendor's advisories, by name and version |
| CI actions and build tools | The repository's advisories; actions pinned to a full commit |
| Outside services and self-hosted tools | The vendor's security page |

Search with the product's public name and version only. Results that are not from the vendor, OSV, GitHub Advisories, NVD or CISA are leads to confirm.

Done when each row has a result, with its source and date, or a line that says why it was not checked.

## 3. Decide what reaches the project

In this order: under attack now, then critical and high in what runs in production, then by exploit chance, then development tools. A vulnerable build tool matters when it handles outside code, as CI does.

For each, read the advisory and answer from the code: is the affected function or setting used, can outside input reach it, and does the attacker need something this project does not give?

| State | Needs |
|---|---|
| Fix | Reachable, or not ruled out |
| Not reachable | The file or setting that shows it, and what would change that |
| Accepted | The user's decision, the reason, and a date to look again |

When unsure, it is reachable. When the fix is a small update, update instead of arguing.

A known malicious package (`MAL-`) is an incident, not an update: say so at once, and treat the secrets of every machine that installed it as taken.

## 4. Close it

On a branch of its own, with one commit for each group of updates:

1. Choose the smallest version that fixes it and installs on the project's runtime, and read the changelog between the two.
2. Update through the package manager so the lock file changes with it. For a package brought in by another, update the parent first; an override is the second choice, with a note about when to remove it.
3. When no fix exists: turn the feature off, refuse the input at the edge, or replace the package.
4. Run the full tests, and exercise the part that uses the package. When the project itself calls the dangerous function, test it after the update: the lookup turns clean, and the call may still be unsafe.
5. Run the lookup again.

Before adding or replacing a package, check rule G1.

Done when a second lookup shows every remaining result as not reachable or accepted, in writing.

## 5. Report and keep watching

Tell the user in plain words what was found, what an attacker could have done here, what was fixed and what is left. Published does not mean harmless to repeat: which holes are still open in the live version stays out of public issues, commits and pull requests until it is updated.

Offer to add the lookup to CI, with exit codes 1 and 2 as failures, and a weekly run, since new records appear for old versions.

A clean result covers published vulnerabilities only. Mistakes in the project's own code are the work of `attack-my-app`.
