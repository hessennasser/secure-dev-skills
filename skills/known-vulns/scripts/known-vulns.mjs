#!/usr/bin/env node
// Finds published vulnerabilities in the exact package versions a project locks.
//   node known-vulns.mjs [folder] [--list] [--skip <name prefix>]... [--prod] [--json]
//
// Sends public package names and versions to api.osv.dev, and CVE numbers to api.first.org.
// Packages from a private registry are not sent. --list shows what would be sent, and sends nothing.
//
// Exit code: 0 checked and clean, 1 vulnerabilities found, 2 the check is incomplete.
import { resolve } from 'node:path';
import { readProject } from './lockfiles.mjs';
import { LEVELS, fixFor, levelOf } from './versions.mjs';

const OSV = process.env.OSV_API ?? 'https://api.osv.dev';
const KEV = process.env.KEV_URL ?? 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
const EPSS = process.env.EPSS_API ?? 'https://api.first.org/data/v1/epss';

const args = process.argv.slice(2);
const skips = [], flags = new Set();
let folder = '.';
for (let i = 0; i < args.length; i++) {
    if (args[i] === '--skip') skips.push(args[++i]);
    else if (['--list', '--prod', '--json'].includes(args[i])) flags.add(args[i]);
    else if (args[i].startsWith('--')) { console.error(`Unknown option ${args[i]}`); process.exit(2); }
    else folder = args[i];
}
if (skips.includes(undefined)) { console.error('--skip needs a name prefix'); process.exit(2); }

const project = readProject(resolve(folder));
const incomplete = project.unread.map((u) => `${u.file}: ${u.why}`);
const unique = new Map();
let skipped = 0;
for (const p of project.packages) {
    if (skips.some((s) => p.name.startsWith(s))) { skipped++; continue; }
    if (flags.has('--prod') && p.dev) continue;
    const key = `${p.ecosystem}|${p.name}|${p.version}`;
    const seen = unique.get(key);
    if (seen) { seen.files.add(p.file); seen.dev &&= Boolean(p.dev); }
    else unique.set(key, { ...p, dev: Boolean(p.dev), files: new Set([p.file]) });
}
const packages = [...unique.values()];

if (flags.has('--list')) {
    for (const p of packages) console.log(`${p.ecosystem}\t${p.name}\t${p.version}`);
    console.error(`${packages.length} names would be sent. ${project.hidden.length} from private sources would not, ${skipped} skipped by you.`);
    process.exit(0);
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function ask(url, body) {
    for (let attempt = 1; ; attempt++) {
        try {
            const answer = await fetch(url, {
                signal: AbortSignal.timeout(20_000),
                ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
            });
            if (answer.ok) return await answer.json();
            throw new Error(`${new URL(url).host} answered ${answer.status}`);
        } catch (error) {
            if (attempt === 3) throw error;
            await wait(500 * attempt);
        }
    }
}
async function each(items, limit, work) {
    const queue = [...items];
    await Promise.all(Array.from({ length: limit }, async () => { while (queue.length) await work(queue.shift()); }));
}

async function main() {
    const hits = new Map();
    let pending = packages.map((p) => ({ p, token: undefined }));
    while (pending.length) {
        const next = [];
        for (let i = 0; i < pending.length; i += 1000) {
            const part = pending.slice(i, i + 1000);
            try {
                const { results } = await ask(`${OSV}/v1/querybatch`, {
                    queries: part.map(({ p, token }) => ({ package: { name: p.name, ecosystem: p.ecosystem }, version: p.version, ...(token ? { page_token: token } : {}) })),
                });
                if (results?.length !== part.length) throw new Error('the answer does not match the question');
                results.forEach((r, n) => {
                    for (const v of r.vulns ?? []) (hits.get(v.id) ?? hits.set(v.id, new Set()).get(v.id)).add(part[n].p);
                    if (r.next_page_token) next.push({ p: part[n].p, token: r.next_page_token });
                });
            } catch (error) {
                incomplete.push(`${part.length} packages were NOT checked: ${error.message}`);
            }
        }
        pending = next;
    }

    const found = new Map();
    await each(hits.keys(), 20, async (id) => {
        let vuln;
        try { vuln = await ask(`${OSV}/v1/vulns/${encodeURIComponent(id)}`); } catch (error) {
            incomplete.push(`${id}: details could not be read (${error.message})`);
            vuln = { id, summary: 'details could not be read' };
        }
        if (vuln.withdrawn) return;
        const ids = [vuln.id, ...(vuln.aliases ?? [])];
        for (const p of hits.get(id)) {
            const key = `${p.ecosystem}|${p.name}|${p.version}`;
            const list = found.get(key) ?? found.set(key, { package: p, vulns: [] }).get(key);
            const twin = list.vulns.find((v) => v.ids.some((x) => ids.includes(x)));
            const mine = { ids, level: levelOf(vuln), summary: vuln.summary ?? String(vuln.details ?? '').split('\n')[0].slice(0, 140), fixed: fixFor(vuln, p) };
            if (!twin) list.vulns.push(mine);
            else {
                twin.ids = [...new Set([...twin.ids, ...ids])];
                twin.fixed ??= mine.fixed;
                if (LEVELS.indexOf(mine.level) < LEVELS.indexOf(twin.level)) twin.level = mine.level;
                if (mine.ids[0].startsWith('GHSA-') && mine.summary) twin.summary = mine.summary;
            }
        }
    });

    const rows = [...found.values()].flatMap(({ package: p, vulns }) => vulns.map((v) => ({ ...v, p, cve: v.ids.filter((x) => x.startsWith('CVE-')) })));
    const cves = [...new Set(rows.flatMap((r) => r.cve))];
    const exploited = new Set(), chance = new Map();
    if (cves.length) await Promise.all([
        ask(KEV).then((d) => d.vulnerabilities.forEach((v) => exploited.add(v.cveID))).catch((e) => incomplete.push(`The list of vulnerabilities under attack was not read: ${e.message}`)),
        each(Array.from({ length: Math.ceil(cves.length / 100) }, (_, i) => cves.slice(i * 100, i * 100 + 100)), 4, (part) =>
            ask(`${EPSS}?cve=${part.join(',')}`).then((d) => d.data.forEach((x) => chance.set(x.cve, Number(x.epss)))).catch((e) => incomplete.push(`Exploit chances were not read: ${e.message}`))),
    ]);
    for (const r of rows) {
        r.exploited = r.cve.some((c) => exploited.has(c));
        r.chance = Math.max(-1, ...r.cve.map((c) => chance.get(c) ?? -1));
    }
    rows.sort((a, b) => b.exploited - a.exploited || a.p.dev - b.p.dev || LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || b.chance - a.chance);
    if (!packages.length) incomplete.push('No package version was found, so nothing was checked.');
    const code = incomplete.length ? 2 : rows.length ? 1 : 0;

    if (flags.has('--json')) {
        console.log(JSON.stringify({
            complete: !incomplete.length, checked: packages.length, notSent: project.hidden.length + skipped, incomplete,
            findings: rows.map((r) => ({ package: r.p.name, version: r.p.version, ecosystem: r.p.ecosystem, dev: r.p.dev, files: [...r.p.files], ids: r.ids, level: r.level, underAttack: r.exploited, exploitChance: r.chance < 0 ? null : r.chance, fixed: r.fixed, summary: r.summary })),
        }, null, 2));
        return code;
    }
    console.log(`Checked ${packages.length} packages from ${project.locks.length} lock files, ${new Date().toISOString().slice(0, 10)}.`);
    if (project.hidden.length + skipped) console.log(`Not sent and not checked: ${project.hidden.length} from private sources, ${skipped} skipped by you.`);
    console.log(`Vulnerabilities: ${rows.length} in ${found.size} packages. Under attack now (CISA KEV): ${rows.filter((r) => r.exploited).length}.`);
    for (const r of rows) {
        const marks = [r.level, r.exploited && 'UNDER ATTACK', r.chance >= 0 && `${(r.chance * 100).toFixed(1)}% exploit chance`, r.p.dev && 'development only'].filter(Boolean).join(', ');
        console.log(`\n${r.p.name} ${r.p.version} (${r.p.ecosystem})  ${marks}\n  ${r.cve[0] ?? r.ids[0]}: ${r.summary}\n  Fixed in: ${r.fixed ?? 'no fixed version published'}\n  From: ${[...r.p.files].join(', ')}`);
    }
    if (incomplete.length) console.log(`\nINCOMPLETE. This is not a clean result:\n${incomplete.map((x) => `- ${x}`).join('\n')}`);
    else if (!rows.length) console.log('No published vulnerability in these versions. This says nothing about the project\'s own code.');
    return code;
}

process.exitCode = await main();
