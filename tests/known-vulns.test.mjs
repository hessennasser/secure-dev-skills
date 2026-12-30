import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { compare, cvss3, fixFor, levelOf } from '../skills/known-vulns/scripts/versions.mjs';

const script = new URL('../skills/known-vulns/scripts/known-vulns.mjs', import.meta.url).pathname;
const lock = (packages) => {
    const dir = mkdtempSync(join(tmpdir(), 'sds-'));
    writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages }));
    return dir;
};
const run = (args, env) => new Promise((done) => execFile(process.execPath, [script, ...args], { env: { ...process.env, ...env } }, (error, stdout, stderr) => done({ code: error?.code ?? 0, stdout, stderr })));

/** A small copy of the services the script asks. */
async function services(answers) {
    const seen = [];
    const server = createServer(async (req, res) => {
        let body = '';
        for await (const part of req) body += part;
        seen.push({ url: req.url, body });
        const answer = Object.entries(answers).find(([path]) => req.url.startsWith(path))?.[1];
        res.statusCode = answer ? 200 : 503;
        res.end(JSON.stringify(typeof answer === 'function' ? answer(body && JSON.parse(body), req.url) : answer ?? {}));
    });
    await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
    const base = `http://127.0.0.1:${server.address().port}`;
    return { seen, env: { OSV_API: base, KEV_URL: `${base}/kev`, EPSS_API: `${base}/epss` }, stop: () => server.close() };
}
const record = (id, extra = {}) => ({ id, aliases: ['CVE-2099-0001'], summary: 'A hole', database_specific: { severity: 'HIGH' }, affected: [{ package: { ecosystem: 'npm', name: 'x' }, ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '1.2.0' }] }] }], ...extra });

test('versions are ordered as numbers, and a pre-release comes first', () => {
    assert.ok(compare('1.10.0', '1.9.9') > 0);
    assert.ok(compare('2.0.0-rc.1', '2.0.0') < 0);
    assert.ok(compare('2.0.0-rc.10', '2.0.0-rc.9') > 0);
    assert.equal(compare('v1.0', '1.0.0'), 0);
});

test('scores match the published CVSS examples', () => {
    assert.equal(cvss3('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'), 9.8);
    assert.equal(cvss3('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H'), 10);
    assert.equal(cvss3('CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N'), 6.1);
    assert.equal(levelOf({ id: 'MAL-2099-1' }), 'CRITICAL');
    assert.equal(levelOf({ id: 'X', database_specific: { severity: 'MODERATE' } }), 'MEDIUM');
});

test('the fix comes from the branch that is installed', () => {
    const affected = [{ package: { ecosystem: 'npm', name: 'x' }, ranges: [{ type: 'SEMVER', events: [{ introduced: '1.0.0' }, { fixed: '1.5.0' }] }, { type: 'SEMVER', events: [{ introduced: '2.0.0' }, { fixed: '2.3.0' }] }] }];
    assert.equal(fixFor({ affected }, { name: 'x', ecosystem: 'npm', version: '2.1.0' }), '2.3.0');
    assert.equal(fixFor({ affected }, { name: 'x', ecosystem: 'npm', version: '1.1.0' }), '1.5.0');
    assert.equal(fixFor({ affected: [] }, { name: 'x', ecosystem: 'npm', version: '1.1.0' }), null);
});

test('two records of one hole become one finding, marked when it is under attack', async (t) => {
    const s = await services({
        '/v1/querybatch': (q) => ({ results: q.queries.map((x) => (x.package.name === 'x' ? { vulns: [{ id: 'GHSA-a' }, { id: 'OTHER-1' }] } : {})) }),
        '/v1/vulns/GHSA-a': record('GHSA-a'), '/v1/vulns/OTHER-1': record('OTHER-1'),
        '/kev': { vulnerabilities: [{ cveID: 'CVE-2099-0001' }] }, '/epss': { data: [{ cve: 'CVE-2099-0001', epss: '0.5' }] },
    });
    t.after(s.stop);
    const r = await run([lock({ 'node_modules/x': { version: '1.0.0' }, 'node_modules/y': { version: '1.0.0' } }), '--json'], s.env);
    const out = JSON.parse(r.stdout);
    assert.equal(r.code, 1);
    assert.equal(out.findings.length, 1);
    assert.deepEqual([out.findings[0].underAttack, out.findings[0].fixed, out.findings[0].exploitChance], [true, '1.2.0', 0.5]);
});

test('every page of an answer is read, and withdrawn records are left out', async (t) => {
    const s = await services({
        '/v1/querybatch': (q) => ({ results: q.queries.map((x) => (x.page_token ? { vulns: [{ id: 'GHSA-b' }] } : { vulns: [{ id: 'GHSA-w' }], next_page_token: 'more' })) }),
        '/v1/vulns/GHSA-w': record('GHSA-w', { withdrawn: '2099-01-01', aliases: [] }), '/v1/vulns/GHSA-b': record('GHSA-b'), '/kev': { vulnerabilities: [] }, '/epss': { data: [] },
    });
    t.after(s.stop);
    const out = JSON.parse((await run([lock({ 'node_modules/x': { version: '1.0.0' } }), '--json'], s.env)).stdout);
    assert.deepEqual(out.findings.map((f) => f.ids[0]), ['GHSA-b']);
});

test('a service that is down is never a clean result', async (t) => {
    const s = await services({});
    t.after(s.stop);
    const r = await run([lock({ 'node_modules/x': { version: '1.0.0' } })], s.env);
    assert.equal(r.code, 2);
    assert.match(r.stdout, /INCOMPLETE/);
    assert.doesNotMatch(r.stdout, /No published vulnerability/);
});

test('nothing found is clean, nothing read is not', async (t) => {
    const s = await services({ '/v1/querybatch': (q) => ({ results: q.queries.map(() => ({})) }) });
    t.after(s.stop);
    assert.equal((await run([lock({ 'node_modules/x': { version: '1.0.0' } })], s.env)).code, 0);
    assert.equal((await run([mkdtempSync(join(tmpdir(), 'sds-'))], s.env)).code, 2);
});

test('--list sends nothing; private and skipped names are never sent', async (t) => {
    const s = await services({ '/v1/querybatch': (q) => ({ results: q.queries.map(() => ({})) }) });
    t.after(s.stop);
    const dir = lock({ 'node_modules/x': { version: '1.0.0' }, 'node_modules/@own/a': { version: '1.0.0' }, 'node_modules/secret': { version: '1.0.0', resolved: 'https://npm.example.test/s.tgz' } });
    assert.equal((await run([dir, '--list'], s.env)).code, 0);
    assert.equal(s.seen.length, 0);
    await run([dir, '--skip', '@own/'], s.env);
    const sent = s.seen.map((x) => x.body).join();
    assert.match(sent, /"x"/);
    assert.doesNotMatch(sent, /@own|secret/);
});
