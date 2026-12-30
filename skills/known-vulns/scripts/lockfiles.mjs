// Reads exact package versions from lock files. No dependencies; runs nothing from the project.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';

export const SKIP_DIRS = new Set(['node_modules', 'vendor', '.git', 'dist', 'build', 'coverage', 'target', '.next', '.venv', 'venv', '__pycache__', 'Pods', '.gradle', '.terraform', '.dart_tool']);

export function* walk(dir, depth = 0) {
    if (depth > 8) return;
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
            if (!SKIP_DIRS.has(entry.name)) yield* walk(path, depth + 1);
        } else if (entry.isFile()) yield path;
    }
}

const unquote = (s) => s.trim().replace(/^['"]|['"]$/g, '');
const isPublicNpm = (url) => !url || /^https:\/\/(registry\.npmjs\.org|registry\.yarnpkg\.com)\//.test(url);

// Each reader returns { packages: [{ name, version, dev }], private: [names], unread: [reasons] }.
const result = () => ({ packages: [], private: [], unread: [] });

function npmLock(text) {
    const out = result();
    const lock = JSON.parse(text);
    if (lock.packages) {
        for (const [path, p] of Object.entries(lock.packages)) {
            if (!path.includes('node_modules/') || p.link) continue;
            const name = p.name ?? path.slice(path.lastIndexOf('node_modules/') + 13);
            if (!p.version) out.unread.push(`${name}: no version in the lock file`);
            else if (!isPublicNpm(p.resolved)) out.private.push(name);
            else out.packages.push({ name, version: p.version, dev: Boolean(p.dev || p.devOptional), sourceKnown: Boolean(p.resolved) });
        }
        return out;
    }
    const visit = (deps = {}) => {
        for (const [key, p] of Object.entries(deps)) {
            const alias = /^npm:(.+)@([^@]+)$/.exec(p.version ?? '');
            const name = alias ? alias[1] : key;
            const version = alias ? alias[2] : p.version;
            if (!/^\d/.test(version ?? '') || !isPublicNpm(p.resolved)) out.private.push(name);
            else out.packages.push({ name, version, dev: Boolean(p.dev), sourceKnown: Boolean(p.resolved) });
            visit(p.dependencies);
        }
    };
    visit(lock.dependencies);
    return out;
}

function yarnLock(text) {
    const out = result();
    for (const block of text.split(/\r?\n(?=\S)/)) {
        const head = /^(?!#|__metadata)(.+):\s*$/m.exec(block.split('\n')[0])?.[1];
        if (!head) continue;
        const version = /^\s+version:?\s+"?([^"\s]+)"?/m.exec(block)?.[1];
        const berry = /^\s+resolution:\s+"(.+)"/m.exec(block)?.[1];
        const first = unquote(head.split(',')[0]);
        if (berry) {
            const m = /^(@?[^@]+)@npm:([^:]+)/.exec(berry);
            if (m) out.packages.push({ name: m[1], version: version ?? m[2] });
            else if (!/@workspace:/.test(berry)) out.private.push(berry);
            continue;
        }
        const name = /@npm:(@?[^@]+)@/.exec(first)?.[1] ?? /^(@?[^@]+)@/.exec(first)?.[1];
        const url = /^\s+resolved\s+"(.+?)"/m.exec(block)?.[1];
        if (!name || !version) out.unread.push(`${first}: not understood`);
        else if (!isPublicNpm(url)) out.private.push(name);
        else out.packages.push({ name, version, sourceKnown: Boolean(url) });
    }
    return out;
}

function pnpmLock(text) {
    const out = result();
    const section = /^packages:\s*\n([\s\S]*?)(?=^\S|(?![\s\S]))/m.exec(text)?.[1] ?? '';
    for (const block of section.split(/\r?\n(?= {2}\S)/)) {
        const key = /^\s{2}(.+?):\s*$/m.exec(block)?.[1];
        if (!key) continue;
        const id = unquote(key).replace(/^\//, '').replace(/\(.*$/, '');
        const m = /^(@[^/]+\/[^@/]+|[^@/]+)[@/](\d[^_/]*)/.exec(id);
        const tarball = /tarball:\s*([^,}\s]+)/.exec(block)?.[1];
        if (!m || (tarball && !isPublicNpm(unquote(tarball)))) out.private.push(id);
        else out.packages.push({ name: m[1], version: m[2], dev: /^\s+dev:\s*true/m.test(block) });
    }
    return out;
}

function composerLock(text) {
    const out = result();
    const lock = JSON.parse(text);
    for (const [list, dev] of [[lock.packages, false], [lock['packages-dev'], true]])
        for (const p of list ?? []) {
            const version = String(p.version).replace(/^v/, '');
            if (!/packagist\.org/.test(p['notification-url'] ?? '')) out.private.push(p.name);
            else if (!/^\d/.test(version)) out.unread.push(`${p.name}: ${p.version} is a branch, not a version`);
            else out.packages.push({ name: p.name, version, dev });
        }
    return out;
}

function pipfileLock(text) {
    const out = result();
    const lock = JSON.parse(text);
    const own = (lock._meta?.sources ?? []).filter((s) => !/\/\/pypi\.org\//.test(s.url)).map((s) => s.name);
    for (const [list, dev] of [[lock.default, false], [lock.develop, true]])
        for (const [name, p] of Object.entries(list ?? {})) {
            if (own.includes(p.index)) out.private.push(name);
            else if (p.version?.startsWith('==')) out.packages.push({ name, version: p.version.slice(2), dev });
            else out.unread.push(`${name}: no exact version`);
        }
    return out;
}

const tomlPackages = (text) => text.split(/^\[\[package\]\]\s*$/m).slice(1);
const tomlValue = (block, key) => new RegExp(`^${key}\\s*=\\s*"([^"]*)"`, 'm').exec(block)?.[1];

function pythonToml(text) {
    const out = result();
    for (const block of tomlPackages(text)) {
        const name = tomlValue(block, 'name');
        const version = tomlValue(block, 'version');
        const uv = /^source\s*=\s*\{(.+)\}/m.exec(block)?.[1];
        const poetry = /^\[package\.source\]([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(block)?.[1];
        const from = uv ?? poetry;
        if (uv && /editable|virtual/.test(uv)) continue;
        if (from && !/pypi\.org/.test(from)) out.private.push(name);
        else if (name && version) out.packages.push({ name, version });
        else out.unread.push(`${name ?? 'a package'}: no version`);
    }
    return out;
}

function requirements(text) {
    const out = result();
    if (/^\s*(--(extra-)?index-url|-i)\s+(?!https:\/\/pypi\.org)/m.test(text)) {
        out.unread.push('uses another package index, so public and private names cannot be told apart: name the public ones with an official tool');
        return out;
    }
    if (/\S/.test(text) && !/--hash=|^\s*#\s*via\b|autogenerated by (pip-compile|uv)/m.test(text))
        out.unread.push('looks written by hand, so the packages that these ones bring in may be missing. Use pip-audit in the installed environment, or a lock file');
    for (const raw of text.replace(/\\\r?\n/g, ' ').split(/\r?\n/)) {
        const line = raw.replace(/(^|\s)#.*$/, '').trim();
        if (!line || line.startsWith('-')) continue;
        const exact = /^([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?\s*===?\s*([^\s;,*]+)(?=\s|;|$)/.exec(line);
        if (exact) out.packages.push({ name: exact[1], version: exact[2] });
        // Only the name is repeated: the rest of the line can hold a password in an address.
        else out.unread.push(`${/^[A-Za-z0-9][\w.-]*(?![\w.-]*[+:])/.exec(line)?.[0] ?? 'a package from an address'}: no exact version`);
    }
    return out;
}

function goMod(text) {
    const out = result();
    const clean = text.replace(/\/\/.*$/gm, '');
    const replaced = new Set([...clean.matchAll(/^\s*(?:replace\s+)?(\S+)(?:\s+v\S+)?\s+=>/gm)].map((m) => m[1]));
    const lines = [...clean.matchAll(/^require\s+(\S+)\s+(v\S+)/gm)].map((m) => [m[1], m[2]]);
    for (const group of clean.matchAll(/^require\s*\(([\s\S]*?)^\)/gm))
        for (const m of group[1].matchAll(/^\s*(\S+)\s+(v\S+)/gm)) lines.push([m[1], m[2]]);
    for (const [name, version] of lines) {
        if (replaced.has(name)) out.unread.push(`${name}: replaced in go.mod, check what replaces it`);
        else out.packages.push({ name, version: version.replace(/^v/, '').replace(/\+incompatible$/, '') });
    }
    const go = /^toolchain\s+go(\d[\w.]*)/m.exec(clean)?.[1] ?? /^go\s+(\d+\.\d+\.\d+)/m.exec(clean)?.[1];
    if (go) out.packages.push({ name: 'stdlib', version: go });
    else out.unread.push('stdlib: go.mod names no exact Go version; check the one that builds the release');
    return out;
}

function cargoLock(text) {
    const out = result();
    for (const block of tomlPackages(text)) {
        const source = tomlValue(block, 'source');
        if (!source) continue;
        const name = tomlValue(block, 'name');
        if (/crates\.io-index|index\.crates\.io/.test(source)) out.packages.push({ name, version: tomlValue(block, 'version') });
        else out.private.push(name);
    }
    return out;
}

function gemfileLock(text) {
    const out = result();
    for (const section of text.split(/\r?\n(?=[A-Z][A-Z ]+\r?$)/m)) {
        const kind = section.split(/\r?\n/)[0].trim();
        if (!['GEM', 'GIT', 'PATH'].includes(kind)) continue;
        const open = kind === 'GEM' && [...section.matchAll(/^\s+remote:\s*(\S+)/gm)].every((m) => /^https:\/\/rubygems\.org\/?$/.test(m[1]));
        for (const m of section.matchAll(/^ {4}(\S+) \(([^)]+)\)\s*$/gm))
            if (open) out.packages.push({ name: m[1], version: m[2].replace(/-(x86|x64|arm|aarch|java|universal).*$/, '') });
            else out.private.push(m[1]);
    }
    return out;
}

function nugetLock(text) {
    const out = result();
    for (const group of Object.values(JSON.parse(text).dependencies ?? {}))
        for (const [name, p] of Object.entries(group))
            if (p.type !== 'Project' && p.resolved) out.packages.push({ name, version: p.resolved });
    return out;
}

function pubspecLock(text) {
    const out = result();
    for (const block of text.split(/\r?\n(?= {2}\S)/)) {
        const name = /^ {2}(\S+):\s*$/m.exec(block)?.[1];
        const version = /^ {4}version:\s*"?([^"\s]+)/m.exec(block)?.[1];
        if (!name || !version) continue;
        const source = /^ {4}source:\s*(\S+)/m.exec(block)?.[1];
        const url = /^\s+url:\s*"?([^"\s]+)/m.exec(block)?.[1];
        if (source === 'sdk') continue;
        if (source !== 'hosted' || (url && !/pub\.dev|pub\.dartlang\.org/.test(url))) out.private.push(name);
        else out.packages.push({ name, version });
    }
    return out;
}

function gradleLock(text) {
    const out = result();
    for (const m of text.matchAll(/^([^#:=\s]+):([^:=\s]+):([^=\s]+)=/gm)) out.packages.push({ name: `${m[1]}:${m[2]}`, version: m[3] });
    return out;
}

function mixLock(text) {
    const out = result();
    for (const m of text.matchAll(/^\s*"[^"]+":\s*\{:(\w+),\s*:?"?([\w-]+)"?,\s*"([^"]+)"/gm))
        if (m[1] === 'hex') out.packages.push({ name: m[2], version: m[3] });
        else out.private.push(m[2]);
    return out;
}

/** npm names that a settings file sends to another registry. Some lock files do not say where a package came from. */
function privateNpm(root, files) {
    const settings = files.filter((f) => /^(\.npmrc|\.yarnrc\.yml)$/.test(basename(f)));
    for (let dir = root; ; dir = dirname(dir)) {
        for (const name of ['.npmrc', '.yarnrc.yml']) if (existsSync(join(dir, name))) settings.push(join(dir, name));
        if (dir === dirname(dir)) break;
    }
    if (existsSync(join(homedir(), '.npmrc'))) settings.push(join(homedir(), '.npmrc'));
    const scopes = new Set();
    let all = false;
    for (const path of new Set(settings)) {
        let text;
        try { text = readFileSync(path, 'utf8'); } catch { continue; }
        for (const m of text.matchAll(/^\s*(?:(@[^:\s]+):)?registry\s*=\s*(\S+)/gm))
            if (!isPublicNpm(`${m[2].replace(/\/$/, '')}/`)) m[1] ? scopes.add(m[1]) : (all = true);
        const yarn = /^npmScopes:\s*\n((?:[ \t]+.*\n?|\n)*)/m.exec(text)?.[1] ?? '';
        for (const m of yarn.matchAll(/^ {2}["']?([\w.-]+)["']?:\s*\n((?: {3,}.*\n?)*)/gm))
            if (/npmRegistryServer/.test(m[2]) && !isPublicNpm(`${unquote(/npmRegistryServer:\s*(\S+)/.exec(m[2])[1]).replace(/\/$/, '')}/`)) scopes.add(`@${m[1]}`);
        const server = /^npmRegistryServer:\s*(\S+)/m.exec(text)?.[1];
        if (server && !isPublicNpm(`${unquote(server).replace(/\/$/, '')}/`)) all = true;
    }
    return { scopes, all };
}

const READERS = [
    [/^(package-lock|npm-shrinkwrap)\.json$/, 'npm', npmLock],
    [/^yarn\.lock$/, 'npm', yarnLock],
    [/^pnpm-lock\.yaml$/, 'npm', pnpmLock],
    [/^composer\.lock$/, 'Packagist', composerLock],
    [/^Pipfile\.lock$/, 'PyPI', pipfileLock],
    [/^(poetry|uv|pdm)\.lock$/, 'PyPI', pythonToml],
    [/^requirements[\w.-]*\.txt$/, 'PyPI', requirements],
    [/^go\.mod$/, 'Go', goMod],
    [/^Cargo\.lock$/, 'crates.io', cargoLock],
    [/^(Gemfile|gems)\.(lock|locked)$/, 'RubyGems', gemfileLock],
    [/^packages\.lock\.json$/, 'NuGet', nugetLock],
    [/^pubspec\.lock$/, 'Pub', pubspecLock],
    [/^gradle\.lockfile$/, 'Maven', gradleLock],
    [/^mix\.lock$/, 'Hex', mixLock],
];

// A manifest and the lock files that would answer for it, in its folder or above it.
const MANIFESTS = [
    [/^package\.json$/, /^(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$/, 'npm audit, pnpm audit or yarn npm audit'],
    [/^composer\.json$/, /^composer\.lock$/, 'composer audit'],
    [/^(pyproject\.toml|Pipfile|setup\.py)$/, /^(poetry|uv|pdm|Pipfile)\.lock$|^requirements[\w.-]*\.txt$/, 'pip-audit'],
    [/^Cargo\.toml$/, /^Cargo\.lock$/, 'cargo audit'],
    [/^Gemfile$/, /^Gemfile\.lock$/, 'bundler-audit'],
    [/^pubspec\.yaml$/, /^pubspec\.lock$/, 'osv-scanner'],
    [/^mix\.exs$/, /^mix\.lock$/, 'mix deps.audit'],
    [/^pom\.xml$/, /^$/, 'OWASP Dependency-Check, or osv-scanner'],
    [/^build\.gradle(\.kts)?$/, /^gradle\.lockfile$/, 'gradle dependency locking, or OWASP Dependency-Check'],
    [/\.(cs|fs|vb)proj$/, /^packages\.lock\.json$/, 'dotnet list package --vulnerable --include-transitive'],
];

/** Every exact version found under a folder, and everything that could not be read. */
export function readProject(root) {
    const files = [...walk(root)];
    const locks = [], packages = [], hidden = [], unread = [];
    const own = privateNpm(root, files);
    for (const path of files) {
        const reader = READERS.find(([name]) => name.test(basename(path)));
        if (!reader) continue;
        const file = relative(root, path) || basename(path);
        try {
            const read = reader[2](readFileSync(path, 'utf8'));
            locks.push({ file, ecosystem: reader[1], count: read.packages.length });
            for (const { sourceKnown, ...p } of read.packages) {
                const elsewhere = reader[1] === 'npm' && !sourceKnown && (own.all || own.scopes.has(p.name.split('/')[0]));
                if (elsewhere) hidden.push({ name: p.name, file });
                else packages.push({ ...p, ecosystem: reader[1], file });
            }
            for (const name of read.private) hidden.push({ name, file });
            for (const why of read.unread) unread.push({ file, why });
            if (!read.packages.length && !read.private.length && !read.unread.length && readFileSync(path, 'utf8').trim())
                unread.push({ file, why: 'no package was read from this file; check it by hand if it is not an empty project' });
        } catch (error) {
            unread.push({ file, why: `could not be read: ${error.message}` });
        }
    }
    const folderOf = (path) => path.slice(0, path.length - basename(path).length);
    for (const path of files) {
        const manifest = MANIFESTS.find(([name]) => name.test(basename(path)));
        if (!manifest) continue;
        const text = readFileSync(path, 'utf8');
        if (basename(path) === 'package.json' && !/"(dev|peer|optional)?[dD]ependencies"\s*:\s*\{\s*"/.test(text)) continue;
        if (basename(path) === 'pyproject.toml' && !/dependencies/.test(text)) continue;
        const here = folderOf(path);
        if (!files.some((f) => manifest[1].test(basename(f)) && here.startsWith(folderOf(f))))
            unread.push({ file: relative(root, path), why: `no lock file, so versions are unknown. Use ${manifest[2]}` });
    }
    return { locks, packages, hidden, unread };
}
