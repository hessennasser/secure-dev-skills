#!/usr/bin/env node
// Prints what a project is made of, from its files. Reads only; runs nothing from the project.
//   node stack.mjs [folder]
import { readFileSync } from 'node:fs';
import { basename, extname, join, relative, resolve } from 'node:path';
import { readProject, walk } from '../../known-vulns/scripts/lockfiles.mjs';

const root = resolve(process.argv[2] ?? '.');
const files = [...walk(root)];
const near = (path) => relative(root, path) || basename(path);
const read = (path) => { try { return readFileSync(path, 'utf8'); } catch { return ''; } };

const LANGUAGES = { '.ts': 'TypeScript', '.tsx': 'TypeScript', '.mts': 'TypeScript', '.js': 'JavaScript', '.jsx': 'JavaScript', '.mjs': 'JavaScript', '.cjs': 'JavaScript', '.vue': 'Vue', '.svelte': 'Svelte', '.py': 'Python', '.php': 'PHP', '.rb': 'Ruby', '.go': 'Go', '.rs': 'Rust', '.java': 'Java', '.kt': 'Kotlin', '.scala': 'Scala', '.cs': 'C#', '.fs': 'F#', '.swift': 'Swift', '.m': 'Objective-C', '.dart': 'Dart', '.ex': 'Elixir', '.exs': 'Elixir', '.c': 'C', '.cpp': 'C++', '.sol': 'Solidity', '.sql': 'SQL', '.tf': 'Terraform', '.sh': 'Shell' };

// The names each manifest asks for directly. Lock files then give the exact versions.
const DIRECT = [
    [/^package\.json$/, 'npm', (t) => { const j = JSON.parse(t); return { ...j.dependencies, ...j.devDependencies }; }],
    [/^composer\.json$/, 'Packagist', (t) => { const j = JSON.parse(t); return { ...j.require, ...j['require-dev'] }; }],
    [/^requirements[\w.-]*\.txt$/, 'PyPI', (t) => Object.fromEntries([...t.matchAll(/^([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?[ \t]*([^\s;#]*)/gm)].map((m) => [m[1], m[2]]))],
    [/^pyproject\.toml$/, 'PyPI', (t) => {
        const listed = /^dependencies\s*=\s*\[([\s\S]*?)^\s*\]/m.exec(t)?.[1] ?? /^dependencies\s*=\s*\[(.*)\]/m.exec(t)?.[1] ?? '';
        const poetry = /^\[tool\.poetry\.dependencies\]([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(t)?.[1] ?? '';
        return Object.fromEntries([
            ...[...listed.matchAll(/["']([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?\s*([^"';]*)/g)].map((m) => [m[1], m[2]]),
            ...[...poetry.matchAll(/^([\w.-]+)\s*=\s*(.+)$/gm)].map((m) => [m[1], m[2]]),
        ]);
    }],
    [/^Pipfile$/, 'PyPI', (t) => Object.fromEntries([...(/^\[packages\]([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(t)?.[1] ?? '').matchAll(/^([\w.-]+)\s*=\s*(.+)$/gm)].map((m) => [m[1], m[2]]))],
    [/^go\.mod$/, 'Go', (t) => Object.fromEntries([...t.matchAll(/^\s*(?:require\s+)?([\w.-]+\.[\w./~-]+)\s+(v\S+)(?!.*\/\/ indirect)/gm)].map((m) => [m[1], m[2]]))],
    [/^Gemfile$/, 'RubyGems', (t) => Object.fromEntries([...t.matchAll(/^\s*gem\s+['"]([^'"]+)['"](?:,\s*['"]([^'"]+)['"])?/gm)].map((m) => [m[1], m[2] ?? '']))],
    [/^Cargo\.toml$/, 'crates.io', (t) => Object.fromEntries([...(/^\[dependencies\]([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(t)?.[1] ?? '').matchAll(/^([\w-]+)\s*=\s*(.+)$/gm)].map((m) => [m[1], m[2]]))],
    [/^pubspec\.yaml$/, 'Pub', (t) => Object.fromEntries([...(/^dependencies:\s*\n((?:[ \t#].*\n?|\n)*)/m.exec(t)?.[1] ?? '').matchAll(/^ {2}(\w+):[ \t]*(.*)$/gm)].map((m) => [m[1], m[2]]))],
    [/^pom\.xml$/, 'Maven', (t) => Object.fromEntries([...t.matchAll(/<(?:dependency|parent)>([\s\S]*?)<\/(?:dependency|parent)>/g)].map(([, b]) => [`${/<groupId>(.*?)</.exec(b)?.[1]}:${/<artifactId>(.*?)</.exec(b)?.[1]}`, /<version>(.*?)</.exec(b)?.[1] ?? 'set by the parent']))],
    [/^build\.gradle(\.kts)?$/, 'Maven', (t) => Object.fromEntries([...t.matchAll(/\b(?:implementation|api|compileOnly|runtimeOnly|kapt|ksp|id)\b[\s(]*['"]([^'"]+)['"](?:\)?\s*version\s*['"]([^'"]+)['"])?/g)].map((m) => [m[1], m[2] ?? '']))],
    [/\.(cs|fs|vb)proj$/, 'NuGet', (t) => Object.fromEntries([[/Sdk="([^"]+)"/.exec(t)?.[1] ?? 'sdk', /<TargetFrameworks?>(.*?)</.exec(t)?.[1] ?? ''], ...[...t.matchAll(/<PackageReference\s+Include="([^"]+)"(?:\s+Version="([^"]+)")?/g)].map((m) => [m[1], m[2] ?? ''])])],
    [/^mix\.exs$/, 'Hex', (t) => Object.fromEntries([...t.matchAll(/\{:(\w+),\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]))],
    [/^Package\.swift$/, 'Swift', (t) => Object.fromEntries([...t.matchAll(/url:\s*"([^"]+)"[^)]*?"([\d.]+)"/g)].map((m) => [m[1], m[2]]))],
];

const languages = {};
for (const f of files) { const name = LANGUAGES[extname(f)]; if (name) languages[name] = (languages[name] ?? 0) + 1; }
console.log('# Languages (files)\n' + (Object.entries(languages).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'none found'));

const { packages, locks } = readProject(root);
const versions = new Map();
for (const p of packages) { const key = `${p.ecosystem}|${p.name.toLowerCase()}`; versions.set(key, new Set([...(versions.get(key) ?? []), p.version])); }
console.log('\n# Parts and their direct packages (locked version, else the range asked for)');
let parts = 0;
for (const path of files) {
    const kind = DIRECT.find(([name]) => name.test(basename(path)));
    if (!kind) continue;
    parts++;
    let wanted;
    try { wanted = kind[2](read(path)); } catch (error) { console.log(`\n${near(path)}: could not be read (${error.message})`); continue; }
    const list = Object.entries(wanted).map(([name, range]) => {
        const exact = versions.get(`${kind[1]}|${name.toLowerCase()}`);
        return `${name} ${exact ? [...exact].slice(0, 3).join(' / ') : `(${String(range).trim() || 'no version'})`}`;
    });
    console.log(`\n${near(path)}\n  ${list.join(', ') || 'no packages'}`);
}
if (!parts) console.log('no manifest found');
console.log('\n# Lock files\n' + (locks.map((l) => `${l.file}: ${l.count} packages`).join('\n') || 'none: versions are not fixed'));

const section = (title, lines) => lines.length && console.log(`\n# ${title}\n${[...new Set(lines)].join('\n')}`);
const lines = (path, pattern) => [...read(path).matchAll(pattern)].map((m) => `${m[1].trim()}  (${near(path)})`);
section('Runtime versions', files.filter((f) => /^(\.nvmrc|\.node-version|\.python-version|\.ruby-version|\.tool-versions|\.php-version|global\.json|runtime\.txt)$/.test(basename(f))).map((f) => `${near(f)}: ${read(f).trim().replace(/\s+/g, ' ').slice(0, 120)}`));
section('Images', files.flatMap((f) => (/Dockerfile|Containerfile/.test(basename(f)) ? lines(f, /^\s*FROM\s+(\S+)/gim) : /compose.*\.ya?ml$/.test(basename(f)) ? lines(f, /^\s*image:\s*(\S+)/gm) : [])));
section('Delivery and servers', files.filter((f) => /(^|\/)(\.github\/workflows\/.+|\.gitlab-ci\.yml|Jenkinsfile|bitbucket-pipelines\.yml|azure-pipelines\.yml|\.circleci\/config\.yml|Dockerfile[^/]*|(docker-)?compose[^/]*\.ya?ml|Caddyfile|nginx[^/]*\.conf|vercel\.json|netlify\.toml|fly\.toml|render\.yaml|Procfile|wrangler\.(toml|jsonc?)|serverless\.ya?ml|Chart\.yaml|firebase\.json|firestore\.rules|supabase\/config\.toml|[^/]+\.tf)$/.test(near(f))).map(near));
section('Instructions for agents and people', files.filter((f) => /^(CLAUDE|AGENTS|SECURITY|CONTRIBUTING|ARCHITECTURE)\.md$|^(stack-profile|system-design|security-ledger)\.md$/i.test(basename(f))).map(near));
