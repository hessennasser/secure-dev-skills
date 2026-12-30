export default {
    lang: 'en', dir: 'ltr', path: '', root: '', other: { href: 'ar/', lang: 'ar', name: 'العربية' },
    title: 'secure-dev-skills: security skills for AI coding agents',
    description: 'Five open skills that help an AI coding agent design, build, attack in a lab and release software against {total} security rules, in any stack.',
    nav: { install: 'Install' },
    h1: 'Attack your own app before someone else does.',
    lead: 'Five skills for AI coding agents. They learn your stack, build against a written list of security rules, look for published vulnerabilities, attack a copy of your app in a lab, and keep every fix as a test.',
    ledger: {
        title: 'The same six requests to a shop', off: 'Without the rules', on: 'With the rules', open: 'Open', held: 'Held',
        rows: [
            ['A2', 'Customer B opens the order of customer A', '200, name and address shown', '404, like an order that does not exist'],
            ['A6', 'A profile update that also says “role: admin”', '200, now an admin', '400, unknown field'],
            ['M2', '20 people use a 5-use code at the same moment', '20 discounts given', '5 discounts given'],
            ['M3', 'The success page is opened without paying', 'Order marked as paid', 'Order waits for the provider'],
            ['I2', 'A removed team member uses an old key', '200, still inside', '401, stopped with the account'],
            ['T2', 'The rate limiter is down', 'Unlimited password guesses', 'Login refuses until it is back'],
        ],
    },
    stages: {
        title: 'One skill for each stage of the work', lead: 'Ask in your own words. The agent picks the skill, and each one leaves a file that the next one reads.',
        rows: [
            ['Learn', 'What is this project built with?', 'stack-profile', 'The real stack at its exact versions, and how each rule is enforced in it, with links to official documentation.'],
            ['Design', 'Start a clinic booking project', 'secure-build', 'A system design you approve before any code: actors, data, boundaries, and what happens when a step runs twice or stops halfway.'],
            ['Build', 'Add card payments', 'secure-build', 'The abuse test first. It fails, the code is written, it passes. A ledger shows which rules are held and which are open.'],
            ['Check', 'Do we have known vulnerabilities?', 'known-vulns', 'Your exact package versions against public records, sorted by what is under attack now, with the version that fixes each.'],
            ['Attack', 'Attack the payment part', 'attack-my-app', 'Each hole proven on a copy with made-up accounts, fixed at the cause, looked for elsewhere, and kept as a test.'],
            ['Release', 'Is this version ready?', 'secure-release', 'Ready, or not ready and why, with evidence from today. Then watching, updates, and a plan for a bad day.'],
        ],
    },
    stack: {
        title: 'It studies your stack instead of assuming one', lead: 'The rules are the same in every language. The setting that enforces them is not, and it changes between versions. So the agent reads your lock files, then asks the official documentation of those versions.',
        columns: [
            ['What it finds out', ['Is a new route open or closed by default?', 'What happens to a query when the owner is missing?', 'Can a request set a field that nobody listed?', 'Which limits are unlimited until you set them?', 'Is this version still supported?']],
            ['Where it looks for known holes', ['OSV, with the GitHub Advisory Database and the language databases', 'The CISA list of vulnerabilities under attack', 'EPSS, the chance of an attack in the next 30 days', 'Lock files of npm, Yarn, pnpm, Composer, Python, Go, Rust, Ruby, .NET, Dart, Gradle and Elixir', 'Vendor security pages for servers, databases and images']],
        ],
    },
    rules: {
        title: '{total} rules, each with its attack and its check', lead: 'One list for building and for attacking. A rule without a test counts as open, whatever the code looks like.', link: 'Read the rules',
        groups: { A: 'Access', I: 'Identity and sessions', N: 'Input', M: 'Money and limits', R: 'Resources', U: 'Uploaded files', O: 'Outbound requests', T: 'Trust in the client', S: 'Secrets and config', B: 'Browser', P: 'Production', D: 'Data and privacy', L: 'LLM features', G: 'Building with AI' },
    },
    tested: {
        title: 'What was tested', lead: 'Two trials in December 2026, on small samples. They show that the method works. They do not prove that it finds everything.',
        columns: [
            ['A Python shop with planted holes', 'I planted 11 holes and did not tell the agent. It found all 11 and 15 more points. It closed 22 of the 26, two in part, and left two for the owner to decide. Its 29 tests pass on the fixed code, and 25 of them fail on the original.'],
            ['The vulnerability lookup', 'On two real Node.js projects with 449 and 858 packages it gave the same advisories as <code>npm audit</code>. The readers for other languages are tested with sample lock files.'],
        ],
    },
    limits: {
        title: 'Defence only, and what it cannot do', lead: 'Finding holes is part of closing them. The skills are written to stay on that side.',
        columns: [
            ['The limits', ['It attacks a copy of code you own or are hired to work on', 'Live sites get read-only looks, unless you agree to one exact test', 'A proof stops at one made-up record', 'No exploit code, no hiding, no password collection', 'Secrets are named by place and never printed']],
            ['What to know first', ['These are instructions for an agent, not a lock. Permissions still belong in your tools', 'No skill can promise that an app will not be broken into', 'A clean lookup covers published vulnerabilities, not your own code', 'Money, health data and large systems still need a professional test']],
        ],
    },
    install: {
        title: 'Install', copy: 'Copy', done: 'Copied', failed: 'Selected',
        ways: [
            ['Claude Code', ['/plugin marketplace add hessennasser/secure-dev-skills', '/plugin install secure-dev@secure-dev-skills']],
            ['Other agents that read SKILL.md files', ['npx skills add hessennasser/secure-dev-skills']],
        ],
        first: 'Install all five, because they read each other’s files. The scripts need Node.js 20 or newer. Then ask: “Profile this project’s stack, then check it for known vulnerabilities.”',
    },
    footer: { source: 'Source on GitHub', report: 'Report a security problem', license: 'MIT licence. Hessen Nasser, 2026.' },
};
