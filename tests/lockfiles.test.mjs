import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { readProject } from '../skills/known-vulns/scripts/lockfiles.mjs';

function project(files) {
    const root = mkdtempSync(join(tmpdir(), 'sds-'));
    for (const [name, text] of Object.entries(files)) {
        mkdirSync(dirname(join(root, name)), { recursive: true });
        writeFileSync(join(root, name), typeof text === 'string' ? text : JSON.stringify(text));
    }
    return readProject(root);
}
const names = (p) => p.packages.map((x) => `${x.name}@${x.version}`).sort();
const hidden = (p) => p.hidden.map((x) => x.name).sort();

test('npm v3: nested, aliased, development, private and linked packages', () => {
    const p = project({ 'package-lock.json': { lockfileVersion: 3, packages: {
        '': { name: 'app' }, 'packages/a': { version: '1.0.0' },
        'node_modules/a': { link: true, resolved: 'packages/a' },
        'node_modules/x': { version: '1.0.0', resolved: 'https://registry.npmjs.org/x/-/x-1.0.0.tgz' },
        'node_modules/x/node_modules/@s/y': { version: '2.0.0', dev: true, resolved: 'https://registry.npmjs.org/@s/y/-/y-2.0.0.tgz' },
        'node_modules/alias': { name: 'real', version: '3.0.0', resolved: 'https://registry.npmjs.org/real/-/real-3.0.0.tgz' },
        'node_modules/@own/secret': { version: '1.0.0', resolved: 'https://npm.example.test/secret.tgz' },
    } } });
    assert.deepEqual(names(p), ['@s/y@2.0.0', 'real@3.0.0', 'x@1.0.0']);
    assert.equal(p.packages.find((x) => x.name === '@s/y').dev, true);
    assert.deepEqual(hidden(p), ['@own/secret']);
});

test('npm v1 keeps nested packages', () => {
    const p = project({ 'package-lock.json': { lockfileVersion: 1, dependencies: { a: { version: '1.0.0', dependencies: { b: { version: '2.0.0' } } }, g: { version: 'git+ssh://git@example.test/g.git#abc' } } } });
    assert.deepEqual(names(p), ['a@1.0.0', 'b@2.0.0']);
    assert.deepEqual(hidden(p), ['g']);
});

test('yarn 1 and yarn berry', () => {
    const one = project({ 'yarn.lock': '# yarn lockfile v1\n\n\n"@s/a@^1.0.0", "@s/a@^1.1.0":\n  version "1.2.0"\n  resolved "https://registry.yarnpkg.com/@s/a/-/a-1.2.0.tgz#x"\n\nb@^2.0.0:\n  version "2.1.0"\n  resolved "https://npm.example.test/b.tgz"\n\n"c@npm:d@^3.0.0":\n  version "3.0.1"\n' });
    assert.deepEqual(names(one), ['@s/a@1.2.0', 'd@3.0.1']);
    assert.deepEqual(hidden(one), ['b']);
    const berry = project({ 'yarn.lock': '__metadata:\n  version: 8\n\n"app@workspace:.":\n  version: 0.0.0-use.local\n  resolution: "app@workspace:."\n\n"x@npm:^1.0.0":\n  version: 1.4.0\n  resolution: "x@npm:1.4.0"\n' });
    assert.deepEqual(names(berry), ['x@1.4.0']);
});

test('pnpm 9 and pnpm 6, with a private scope named in .npmrc', () => {
    const nine = project({ '.npmrc': '@own:registry=https://npm.example.test/\n', 'pnpm-lock.yaml': "lockfileVersion: '9.0'\n\npackages:\n\n  '@s/a@1.0.0':\n    resolution: {integrity: x}\n\n  '@own/b@1.0.0':\n    resolution: {integrity: x}\n\n  c@2.0.0(react@18.0.0):\n    resolution: {integrity: x}\n\nsnapshots:\n\n  zzz@9.9.9: {}\n" });
    assert.deepEqual(names(nine), ['@s/a@1.0.0', 'c@2.0.0']);
    assert.deepEqual(hidden(nine), ['@own/b']);
    const six = project({ 'pnpm-lock.yaml': "lockfileVersion: '6.0'\n\npackages:\n\n  /@s/a@1.0.0:\n    resolution: {integrity: x}\n    dev: true\n\n  /c@2.0.0(react@18.0.0):\n    resolution: {integrity: x}\n    dev: false\n" });
    assert.deepEqual(names(six), ['@s/a@1.0.0', 'c@2.0.0']);
});

test('a yarn scope on another server is private', () => {
    const p = project({ '.yarnrc.yml': 'npmScopes:\n  own:\n    npmRegistryServer: "https://npm.example.test"\n', 'yarn.lock': '__metadata:\n  version: 8\n\n"@own/x@npm:^1.0.0":\n  version: 1.4.0\n  resolution: "@own/x@npm:1.4.0"\n' });
    assert.deepEqual([names(p), hidden(p)], [[], ['@own/x']]);
});

test('composer: v prefix, private source and branches', () => {
    const url = 'https://packagist.org/downloads/';
    const p = project({ 'composer.lock': { packages: [{ name: 'laravel/framework', version: 'v11.0.0', 'notification-url': url }, { name: 'own/x', version: '1.0.0' }, { name: 'a/b', version: 'dev-main', 'notification-url': url }], 'packages-dev': [{ name: 'c/d', version: '1.0.0', 'notification-url': url }] } });
    assert.deepEqual(names(p), ['c/d@1.0.0', 'laravel/framework@11.0.0']);
    assert.deepEqual(hidden(p), ['own/x']);
    assert.match(p.unread[0].why, /branch/);
});

test('python: uv, poetry, pipenv and requirements', () => {
    assert.deepEqual(names(project({ 'uv.lock': 'version = 1\n\n[[package]]\nname = "app"\nversion = "0.1.0"\nsource = { virtual = "." }\n\n[[package]]\nname = "django"\nversion = "5.0.1"\nsource = { registry = "https://pypi.org/simple" }\n' })), ['django@5.0.1']);
    const poetry = project({ 'poetry.lock': '[[package]]\nname = "a"\nversion = "1.0"\n\n[[package]]\nname = "own"\nversion = "2.0"\n\n[package.source]\ntype = "legacy"\nurl = "https://pypi.example.test/simple"\n' });
    assert.deepEqual([names(poetry), hidden(poetry)], [['a@1.0'], ['own']]);
    assert.deepEqual(names(project({ 'Pipfile.lock': { _meta: { sources: [{ name: 'pypi', url: 'https://pypi.org/simple' }] }, default: { a: { version: '==1.0', index: 'pypi' } }, develop: {} } })), ['a@1.0']);
    const req = project({ 'requirements.txt': 'Flask[async]==2.0.1 ; python_version > "3"\nrequests>=2\n# note\nsix==1.0 \\\n    --hash=sha256:abc\n' });
    assert.deepEqual(names(req), ['Flask@2.0.1', 'six@1.0']);
    assert.match(req.unread[0].why, /requests: no exact version/);
    assert.match(project({ 'requirements.txt': 'flask==2.0.1\n' }).unread[0].why, /written by hand/);
    assert.equal(project({ 'requirements.txt': 'flask==2.0.1\n    # via app\n' }).unread.length, 0);
    const address = project({ 'requirements.txt': 'git+https://user:s3cret@example.test/x.git\n' }).unread.map((u) => u.why).join();
    assert.doesNotMatch(address, /s3cret|user/);
    assert.equal(project({ 'requirements.txt': '--extra-index-url https://pypi.example.test\nown==1.0\n' }).packages.length, 0);
});

test('go, cargo, bundler, nuget, pub, gradle and mix', () => {
    const go = project({ 'go.mod': 'module x\n\ngo 1.22.1\n\nrequire (\n\tgolang.org/x/net v0.1.0\n\tgithub.com/a/b v1.0.0+incompatible // indirect\n\tgithub.com/r/r v1.0.0\n)\n\nreplace github.com/r/r => ../r\n' });
    assert.deepEqual(names(go), ['github.com/a/b@1.0.0', 'golang.org/x/net@0.1.0', 'stdlib@1.22.1']);
    assert.match(go.unread[0].why, /replaced/);
    const cargo = project({ 'Cargo.lock': '[[package]]\nname = "app"\nversion = "0.1.0"\n\n[[package]]\nname = "time"\nversion = "0.1.42"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\n' });
    assert.deepEqual(names(cargo), ['time@0.1.42']);
    const gem = project({ 'Gemfile.lock': 'PATH\n  remote: .\n  specs:\n    own (0.1)\n\nGEM\n  remote: https://rubygems.org/\n  specs:\n    nokogiri (1.10.0-x86_64-linux)\n    rails (6.0.0)\n      actionpack (= 6.0.0)\n\nPLATFORMS\n  ruby\n' });
    assert.deepEqual([names(gem), hidden(gem)], [['nokogiri@1.10.0', 'rails@6.0.0'], ['own']]);
    assert.deepEqual(names(project({ 'packages.lock.json': { version: 1, dependencies: { 'net8.0': { 'Newtonsoft.Json': { type: 'Direct', resolved: '12.0.1' }, own: { type: 'Project' } } } } })), ['Newtonsoft.Json@12.0.1']);
    assert.deepEqual(names(project({ 'pubspec.lock': 'packages:\n  http:\n    dependency: "direct main"\n    description:\n      name: http\n      url: "https://pub.dev"\n    source: hosted\n    version: "0.13.0"\n  flutter:\n    dependency: "direct main"\n    description: flutter\n    source: sdk\n    version: "0.0.0"\nsdks:\n  dart: ">=2.12.0"\n' })), ['http@0.13.0']);
    assert.deepEqual(names(project({ 'gradle.lockfile': '# note\norg.x:y:1.2.3=compileClasspath,runtimeClasspath\nempty=\n' })), ['org.x:y@1.2.3']);
    assert.deepEqual(names(project({ 'mix.lock': '%{\n  "plug": {:hex, :plug, "1.10.0", "abc", [:mix], [], "hexpm", "def"},\n}\n' })), ['plug@1.10.0']);
});

test('what cannot be read is said, never passed over', () => {
    const why = (files) => project(files).unread.map((u) => u.why).join('\n');
    assert.match(why({ 'package-lock.json': '{ broken' }), /could not be read/);
    assert.match(why({ 'package.json': { dependencies: { a: '^1' } } }), /no lock file/);
    assert.match(why({ 'pom.xml': '<project/>' }), /Dependency-Check/);
    assert.match(why({ 'Cargo.lock': 'something else' }), /no package was read/);
    assert.equal(why({ 'package.json': { dependencies: { a: '^1' } }, 'package-lock.json': { lockfileVersion: 3, packages: { 'node_modules/a': { version: '1.0.0' } } } }), '');
    assert.equal(why({ 'apps/a/package.json': { dependencies: { a: '^1' } }, 'yarn.lock': 'a@^1:\n  version "1.0.0"\n' }), '');
});
