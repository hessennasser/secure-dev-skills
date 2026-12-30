// Version order, severity and fixed version, worked out from an OSV record.

/** Compares versions number by number; a pre-release comes before its release. */
export function compare(a, b) {
    const parts = (v) => { const [main, pre] = String(v).replace(/^v/, '').split('+')[0].split(/-(.*)/s); return [main.split('.'), pre]; };
    const [x, xp] = parts(a), [y, yp] = parts(b);
    const step = (p = '0', q = '0') => (/^\d+$/.test(p) && /^\d+$/.test(q) ? Number(p) - Number(q) : p < q ? -1 : p > q ? 1 : 0);
    for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = step(x[i], y[i]); if (d) return d; }
    if (xp === yp) return 0;
    if (!xp) return 1;
    if (!yp) return -1;
    const xs = xp.split('.'), ys = yp.split('.');
    for (let i = 0; i < Math.max(xs.length, ys.length); i++) { const d = step(xs[i], ys[i]); if (d) return d; }
    return 0;
}

const sameName = (p, q) => (p.ecosystem === 'PyPI' ? [p.name, q].map((n) => n.toLowerCase().replace(/[-_.]+/g, '-')).reduce((a, b) => a === b) : p.name.toLowerCase() === q.toLowerCase());

/** The version that closes this hole for the installed one, or null. */
export function fixFor(vuln, p) {
    const all = [];
    for (const affected of vuln.affected ?? []) {
        if (!sameName(p, affected.package?.name ?? '') || affected.package.ecosystem.split(':')[0] !== p.ecosystem) continue;
        for (const range of affected.ranges ?? []) {
            if (range.type === 'GIT') continue;
            let from = null;
            for (const event of range.events) {
                if ('introduced' in event) from = event.introduced;
                if ('fixed' in event) {
                    all.push(event.fixed);
                    if (from !== null && (from === '0' || compare(p.version, from) >= 0) && compare(p.version, event.fixed) < 0) return event.fixed;
                }
            }
        }
    }
    return all.filter((v) => compare(v, p.version) > 0).sort(compare)[0] ?? null;
}

/** CVSS 3 base score, for records that carry only the vector. */
export function cvss3(vector) {
    const m = Object.fromEntries(vector.split('/').slice(1).map((x) => x.split(':')));
    const changed = m.S === 'C';
    const impactOf = { H: 0.56, L: 0.22, N: 0 };
    const iss = 1 - (1 - impactOf[m.C]) * (1 - impactOf[m.I]) * (1 - impactOf[m.A]);
    const impact = changed ? 7.52 * (iss - 0.029) - 3.25 * (iss - 0.02) ** 15 : 6.42 * iss;
    const ease = 8.22 * { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }[m.AV] * { L: 0.77, H: 0.44 }[m.AC] * (changed ? { N: 0.85, L: 0.68, H: 0.5 } : { N: 0.85, L: 0.62, H: 0.27 })[m.PR] * { N: 0.85, R: 0.62 }[m.UI];
    if (impact <= 0) return 0;
    return Math.ceil(Math.min((changed ? 1.08 : 1) * (impact + ease), 10) * 10 - 1e-9) / 10;
}

export const LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNRATED'];
export function levelOf(vuln) {
    if (vuln.id.startsWith('MAL-')) return 'CRITICAL';
    const named = String(vuln.database_specific?.severity ?? '').toUpperCase().replace('MODERATE', 'MEDIUM');
    if (LEVELS.includes(named)) return named;
    const vector = (vuln.severity ?? []).find((s) => /^CVSS:3/.test(s.score))?.score;
    const score = vector ? cvss3(vector) : NaN;
    return score >= 9 ? 'CRITICAL' : score >= 7 ? 'HIGH' : score >= 4 ? 'MEDIUM' : score > 0 ? 'LOW' : 'UNRATED';
}
