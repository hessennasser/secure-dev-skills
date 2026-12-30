# secure-dev-skills

Five skills that help an AI coding agent build software that is safe for its users, in any stack, from the first design to the live server.

[Website](https://hessennasser.github.io/secure-dev-skills/) · [بالعربية](https://hessennasser.github.io/secure-dev-skills/ar/) · [The rules](skills/secure-build/SECURITY-RULES.md)

| Stage | Skill | What it does |
|---|---|---|
| Learn | [`stack-profile`](skills/stack-profile/SKILL.md) | Reads the project's real stack and versions, then finds in official documentation how each security rule is enforced there |
| Design and build | [`secure-build`](skills/secure-build/SKILL.md) | A system design you approve, clear module rules, and features built against a ledger of security rules, abuse test first |
| Check | [`known-vulns`](skills/known-vulns/SKILL.md) | Looks up your exact package versions in public vulnerability records, decides what reaches you, and closes it |
| Attack | [`attack-my-app`](skills/attack-my-app/SKILL.md) | Attacks a copy of your own app in a lab, proves each hole, fixes the cause and keeps the proof as a test |
| Release and operate | [`secure-release`](skills/secure-release/SKILL.md) | A release gate with evidence, deployment, monitoring, updates, and a plan for incidents |

## Install

Claude Code:

```text
/plugin marketplace add hessennasser/secure-dev-skills
/plugin install secure-dev@secure-dev-skills
```

Other agents that read `SKILL.md` files:

```bash
npx skills add hessennasser/secure-dev-skills
```

Install all five, because they read each other's files. The scripts need Node.js 20 or newer and have no dependencies.

Then ask in your own words:

- "Profile this project's stack, then check it for known vulnerabilities."
- "Start a clinic booking project." The agent shows you the design before it writes code.
- "Attack the payment part and fix what you find."
- "Is this version ready to release?"

## How it works with any stack

The rules do not name a framework. The setting that enforces a rule does, and it changes between versions. So the agent reads your lock files, opens the official documentation of those versions, and writes `docs/stack-profile.md`. The other skills work from that file.

The vulnerability lookup reads lock files of npm, Yarn, pnpm, Composer, Pipenv, Poetry, uv, PDM, Go, Cargo, Bundler, NuGet, Pub, Gradle and Mix, and pinned `requirements.txt` files. You can also run it alone:

```bash
node skills/known-vulns/scripts/known-vulns.mjs path/to/project
```

It sends public package names and versions to [OSV](https://osv.dev), and CVE numbers to [FIRST EPSS](https://www.first.org/epss/). Use `--list` to see the names first without sending anything, and `--skip <prefix>` for your own packages. When something cannot be read it says INCOMPLETE and exits with code 2. It does not report a clean result that it did not check.

## What was tested

Two trials in December 2026, on small samples. They show that the method works. They do not prove that it finds everything, and there was no comparison with an agent that works without the skills.

- **A Python shop with planted holes.** I planted 11 holes and did not tell the agent. It found all 11 and 15 more points. It closed 22 of the 26, two in part, and left two for the owner to decide. Its 29 tests pass on the fixed code, and 25 of them fail on the original.
- **The vulnerability lookup.** On two real Node.js projects with 449 and 858 packages it gave the same advisories as `npm audit`. The readers for other languages are tested with sample lock files.

## Defence only

The skills look for holes in order to close them. They tell the agent to attack only a copy of code that you own or are hired to work on, to stop a proof at one made-up record, to leave exploit code alone, and to get your yes for any test on a live site beyond read-only looks.

These are instructions for an agent, not a technical lock. Keep the agent's permissions narrow in your own tools.

No skill can promise that an app will not be broken into. For money, health data and large systems, have a professional test it as well.

## Contributing

Run `npm test` before a pull request. After changing the text of the site or the number of rules, run `node site/build.mjs`. A new rule needs the attack it stops and a check that fails without it. Please leave out names and open holes of real projects.

To report a security problem in this repository, see [SECURITY.md](SECURITY.md).

[MIT](LICENSE)
