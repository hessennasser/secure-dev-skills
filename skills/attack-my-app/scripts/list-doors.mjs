#!/usr/bin/env node
// Lists the ways into a NestJS or Next.js codebase by reading its source.
// Reads only; runs nothing from the project.
//   node list-doors.mjs <src folder> [more folders]
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const roots = process.argv.slice(2);
if (!roots.length) {
    console.error('usage: node list-doors.mjs <src folder> [more folders]');
    process.exit(2);
}
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'out']);
const VERBS = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete', 'All', 'Options', 'Head', 'Sse']);
const HANDLERS = new Set([...VERBS, 'SubscribeMessage', 'Process', 'Cron', 'Interval', 'OnEvent', 'MessagePattern', 'EventPattern']);
const KINDS = new Set(['Controller', 'WebSocketGateway', 'Processor']);
// Decorators that describe or reshape a route, and say nothing about who may call it.
const NOISE = /^(Api[A-Z]|HttpCode|Header|Redirect|Render|UseInterceptors|UsePipes|UseFilters|Injectable|Version$|Optional|Inject)/;
const ACCESS = /guard|role|public|permission|scope|auth|staff|right|policy|space|key/i;

function* files(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (SKIP.has(entry.name) || entry.name.startsWith('.')) continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) yield* files(path);
        else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name) && !/\.(spec|test|e2e-spec|d)\.[jt]sx?$/.test(entry.name)) yield path;
    }
}

/** The index after a string, template, comment or regex starting at i, or i when there is none. */
function skip(s, i) {
    const c = s[i];
    if (c === '/' && s[i + 1] === '/') {
        const end = s.indexOf('\n', i);
        return end < 0 ? s.length : end;
    }
    if (c === '/' && s[i + 1] === '*') {
        const end = s.indexOf('*/', i + 2);
        return end < 0 ? s.length : end + 2;
    }
    if (c === '"' || c === "'") {
        for (let j = i + 1; j < s.length; j++) {
            if (s[j] === '\\') j++;
            else if (s[j] === c || s[j] === '\n') return j + 1;
        }
        return s.length;
    }
    if (c === '`') {
        for (let j = i + 1; j < s.length; j++) {
            if (s[j] === '\\') j++;
            else if (s[j] === '`') return j + 1;
            else if (s[j] === '$' && s[j + 1] === '{') j = balanced(s, j + 1) - 1;
        }
        return s.length;
    }
    if (c === '/') {
        let p = i - 1;
        while (p >= 0 && /\s/.test(s[p])) p--;
        if (p >= 0 && !/[(,=:[!&|?{};+\-*%<>~^]/.test(s[p]) && !/\breturn$/.test(s.slice(Math.max(0, p - 6), p + 1))) return i;
        let set = false;
        for (let j = i + 1; j < s.length && s[j] !== '\n'; j++) {
            if (s[j] === '\\') j++;
            else if (s[j] === '[') set = true;
            else if (s[j] === ']') set = false;
            else if (s[j] === '/' && !set) return j + 1;
        }
    }
    return i;
}

/** The index after the bracket that closes the one at i. */
function balanced(s, i) {
    let depth = 0;
    for (let j = i; j < s.length; ) {
        const next = skip(s, j);
        if (next > j) { j = next; continue; }
        if ('([{'.includes(s[j])) depth++;
        else if (')]}'.includes(s[j]) && --depth === 0) return j + 1;
        j++;
    }
    return s.length;
}

const lineOf = (s, i) => s.slice(0, i).split('\n').length;
const tidy = (text) => text.replace(/\s+/g, ' ').trim();
const access = (list) => list.filter((d) => !HANDLERS.has(d.name) && !KINDS.has(d.name) && !NOISE.test(d.name)).map((d) => '@' + d.name + tidy(d.args));

function pathsOf(args) {
    const inner = args.slice(1, -1).trim();
    if (!inner) return [''];
    const named = inner.startsWith('{') ? /path\s*:\s*(\[[^\]]*\]|[^,}]+)/.exec(inner)?.[1] ?? '' : inner;
    const found = [...named.matchAll(/(['"`])(.*?)\1/g)].map((m) => m[2]);
    return found.length ? found : named ? [`<${tidy(named)}>`] : [''];
}

const routes = [], other = [], globals = [], next = [], missed = [];

function readClassFile(file, s) {
    let pending = [], owner = null, depth = 0;
    for (let i = 0; i < s.length; ) {
        const after = skip(s, i);
        if (after > i) { i = after; continue; }
        const c = s[i];
        if (c === '@') {
            const name = /^@([A-Za-z_$][\w$.]*)/.exec(s.slice(i, i + 120))?.[1];
            if (name) {
                const at = i;
                i += name.length + 1;
                let args = '';
                const gap = /^\s*/.exec(s.slice(i, i + 50))[0].length;
                if (s[i + gap] === '(') {
                    const end = balanced(s, i + gap);
                    args = s.slice(i + gap, end);
                    i = end;
                }
                pending.push({ name, args, at });
                continue;
            }
        }
        if (/[A-Za-z_$]/.test(c)) {
            const word = /^[\w$]+/.exec(s.slice(i, i + 200))[0];
            const start = i;
            i += word.length;
            if (word === 'class') {
                const name = /^\s+([\w$]+)/.exec(s.slice(i, i + 200))?.[1];
                if (name) {
                    owner = { name, decorators: pending, depth: depth + 1 };
                    pending = [];
                    const open = s.indexOf('{', i);
                    if (open > 0) { i = open + 1; depth++; }
                }
                continue;
            }
            if (['export', 'default', 'abstract', 'public', 'private', 'protected', 'async', 'static', 'readonly', 'override'].includes(word) && !/^\s*\(/.test(s.slice(i, i + 50))) continue;
            if (owner && depth === owner.depth) {
                // A method, with or without type parameters. A return type such as Promise<X> has no "(" after it.
                if (/^\s*(<[^(){}]*>)?\s*\(/.test(s.slice(i, i + 300))) {
                    if (pending.length) addHandler(file, s, owner, pending, word, start);
                    pending = [];
                    const open = s.indexOf('(', i);
                    i = open < 0 ? i : balanced(s, open);
                }
            }
            continue;
        }
        if (c === '{') depth++;
        else if (c === '}') {
            depth--;
            if (owner && depth < owner.depth) owner = null;
        } else if (c === ';' || (c === '=' && s[i + 1] !== '>')) pending = [];
        i++;
    }
}

let found = 0;
function addHandler(file, s, owner, decorators, name, at) {
    const where = `${file}:${lineOf(s, at)}`;
    const base = owner.decorators.find((d) => KINDS.has(d.name));
    for (const d of decorators.filter((x) => HANDLERS.has(x.name))) {
        found++;
        if (VERBS.has(d.name)) {
            if (base?.name !== 'Controller') continue;
            for (const a of pathsOf(base.args)) for (const b of pathsOf(d.args))
                routes.push({
                    verb: d.name.toUpperCase(),
                    path: '/' + [a, b].map((x) => x.replace(/^\/+|\/+$/g, '')).filter(Boolean).join('/'),
                    guards: [...access(owner.decorators).map((x) => 'class ' + x), ...access(decorators)],
                    where,
                });
        } else other.push({ kind: d.name, detail: `${owner.name}.${name} ${tidy(d.args)}`, guards: [...access(owner.decorators), ...access(decorators)], where });
    }
}

for (const root of roots) for (const path of files(root)) {
    const s = readFileSync(path, 'utf8');
    const near = relative(process.cwd(), path);
    const file = near.startsWith('..') ? path : near;
    for (const m of s.matchAll(/provide\s*:\s*APP_GUARD[\s\S]{0,160}?(?:useClass|useExisting)\s*:\s*([\w$]+)|useGlobalGuards\(([^;]*)\)/g))
        globals.push(`${m[1] ?? tidy(m[2])}  ${file}:${lineOf(s, m.index)}`);
    if (/@(Controller|WebSocketGateway|Processor|Cron|Interval|OnEvent|MessagePattern|EventPattern)\b/.test(s)) {
        const before = found;
        readClassFile(file, s);
        // Counted a second, simpler way, so that a door the parser loses is reported and not silent.
        const plain = [...s.matchAll(/^[ \t]*@(\w+)\(/gm)].filter((m) => HANDLERS.has(m[1])).length;
        if (plain !== found - before) missed.push(`${file}: ${plain} in the text, ${found - before} read`);
    }
    if (/(^|[\\/])route\.[jt]s$/.test(path))
        for (const m of s.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g))
            next.push({ kind: m[1], detail: '/' + path.split(sep).slice(path.split(sep).lastIndexOf('app') + 1, -1).filter((p) => !/^\(.*\)$/.test(p)).join('/'), where: `${file}:${lineOf(s, m.index)}` });
    if (/^\s*['"]use server['"]/m.test(s))
        for (const m of s.matchAll(/(?:export\s+)?(?:async\s+function\s+([\w$]+)|const\s+([\w$]+)\s*=\s*async)/g))
            next.push({ kind: 'server action', detail: m[1] ?? m[2], where: `${file}:${lineOf(s, m.index)}` });
    if (/[\\/]pages[\\/]api[\\/]/.test(path)) next.push({ kind: 'pages/api', detail: file, where: file });
}

if (!routes.length && !other.length && !next.length && !missed.length) {
    console.error('No NestJS or Next.js doors found here. This is not a result: list them with the method for this framework in DOORS.md.');
    process.exit(2);
}
console.log('# Global guards\n' + (globals.join('\n') || 'none in the folders given; run it on the whole backend to see them'));
console.log(`\n# Routes: ${routes.length}`);
routes.sort((a, b) => a.path.localeCompare(b.path) || a.verb.localeCompare(b.verb));
for (const r of routes) {
    const seen = r.guards.some((g) => ACCESS.test(g));
    console.log([r.verb, r.path, (seen ? '' : 'NONE SEEN ') + r.guards.join(' '), r.where].join('\t'));
}
if (missed.length) console.log('\n# READ THESE FILES BY HAND, some doors were not parsed\n' + missed.join('\n'));
if (other.length) {
    console.log(`\n# Sockets, jobs, timers, events: ${other.length}`);
    for (const o of other) console.log([o.kind, o.detail, o.guards.join(' '), o.where].join('\t'));
}
if (next.length) {
    console.log(`\n# Next.js: ${next.length} (each checks the session itself, or it is open)`);
    for (const n of next) console.log([n.kind, n.detail, n.where].join('\t'));
}
